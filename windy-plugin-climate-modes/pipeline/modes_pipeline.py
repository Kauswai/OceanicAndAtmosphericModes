#!/usr/bin/env python3
"""
Climate modes & oscillations pipeline for windy-plugin-climate-modes -> modes.json (v2)

SST modes (ENSO regions, IOD, IOBM, Atlantic Nino, AMM, Benguela, Dakar, Ningaloo, SIOD,
SASD, California / Chile coastal, SPMM, IPO, AMO, PDO, PMM; see sst_indices.py)
  daily     NOAA OISST v2.1 and NCEP CDAS SST, anomalies vs OISST 1991-2020 (daily_sst.py)
  weekly    NOAA CPC weekly OISST Nino indices, absolute and relative
  monthly   NOAA ERSSTv6 anomalies (1991-2020) + official series (official.py)
  forecast  NCEP CFSv2 ensemble (NMME real-time anomalies, 9 months) + NMME model means

Atmosphere
  AO, NAO, PNA, SAM  NOAA CPC daily indices + CPC's GEFS 31-member 0-15 day forecasts
  AAM, QBO (50 hPa), polar vortex (10 hPa 60N)  GEFS analyses / 31-member forecast (aam.py)
  SOI, equatorial SOI, QBO 30/50 hPa, NPGO      official monthly series

Usage:  python pipeline/modes_pipeline.py --out public/modes.json [--cache .cache]
"""
from __future__ import annotations

import argparse
import csv
import io
import json
import math
import re
import datetime as dt
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

import aam
import daily_sst
import commentary
import eli
import ocean_dyn
import ocean_section
import official
from common import download, http_get, log, rnd, utcnow, ym_str
from ersst import anomalies, climatology, load_ersst, ocean_mask
from sst_indices import SST_KEYS, compute_indices, load_patterns

NMME = 'https://ftp.cpc.ncep.noaa.gov/NMME/realtime_anom'
NMME_MEMBERS_MODEL = 'CFSv2'
NMME_MEAN_MODELS = ['NMME', 'CanESM5', 'GEM5.2_NEMO', 'NASA_GEOS5v2', 'NCAR_CESM1', 'NCAR_CCSM4', 'GFDL_SPEAR']
CPC_TELE = 'https://ftp.cpc.ncep.noaa.gov/cwlinks'
TELE = {
    # id: (cdas observed file, gefs forecast file, csv column)
    'ao': ('norm.daily.ao.cdas.z1000.19500101_current.csv', 'norm.daily.ao.gefs.z1000.120days.csv', 'ao'),
    'nao': ('norm.daily.nao.cdas.z500.19500101_current.csv', 'norm.daily.nao.gefs.z500.120days.csv', 'nao'),
    'pna': ('norm.daily.pna.cdas.z500.19500101_current.csv', 'norm.daily.pna.gefs.z500.120days.csv', 'pna'),
    'sam': ('norm.daily.aao.cdas.z700.19790101_current.csv', 'norm.daily.aao.gefs.z700.120days.csv', 'aao'),
}

DAILY_DAYS = 180
MONTHLY_MONTHS = 72
# ranks of the latest month are computed against the record since this year
RECORD_START = 1950
TELE_DAYS = 180
OFFICIAL_MONTHS = 72


def rlist(values, nd: int = 2) -> list:
    return [rnd(v, nd) for v in values]


# --------------------------------------------------------------------------------------
# ERSSTv6 monthly + CFSv2 / NMME seasonal forecasts
# --------------------------------------------------------------------------------------

def mask_ice(anom: np.ndarray, months: list[tuple[int, int]], clim: np.ndarray) -> np.ndarray:
    out = anom.copy()
    for k, (_, m) in enumerate(months):
        out[k][~ocean_mask(clim, m)] = np.nan
    return out


def monthly_obs(cache: Path, patterns: dict) -> tuple[dict, np.ndarray]:
    months, sst = load_ersst(cache)
    clim = climatology(months, sst)
    # indices from 1950 on: the last MONTHLY_MONTHS go to the plugin, the full record gives ranks
    full = [k for k, (y, _) in enumerate(months) if y >= RECORD_START]
    full_months = [months[k] for k in full]
    anom = mask_ice(anomalies(full_months, sst[full], clim), full_months, clim)
    idx = compute_indices(anom, patterns)
    del anom
    # Peru's ICEN: 3-month running mean of Nino 1+2 (centred; the latest month needs the next)
    n12 = idx['nino12']
    icen = np.full_like(n12, np.nan)
    icen[1:-1] = (n12[:-2] + n12[1:-1] + n12[2:]) / 3
    idx['icen'] = icen
    all_labels = [ym_str(m) for m in full_months]
    records = {k: record_ranks(all_labels, idx[k]) for k in list(SST_KEYS) + ['icen']}
    n = MONTHLY_MONTHS
    series = {k: rlist(idx[k][-n:]) for k in list(SST_KEYS) + ['icen']}
    labels = all_labels[-n:]
    log(f'ERSSTv6 monthly: {labels[0]}..{labels[-1]} (ranks from {all_labels[0]})')
    return {
        'source': 'NOAA ERSSTv6 (monthly anomalies vs 1991-2020)',
        'months': labels,
        'series': series,
        'records': {k: v for k, v in records.items() if v},
    }, clim


def record_ranks(labels: list[str], values) -> dict | None:
    """Rank of the latest value among the same calendar month and among all months."""
    vals = [(lb, float(v)) for lb, v in zip(labels, values) if v is not None and np.isfinite(v)]
    if len(vals) < 240:
        return None
    lb, v = vals[-1]
    same = [x for l, x in vals if l[5:7] == lb[5:7]]
    allv = [x for _, x in vals]
    return {
        'since': vals[0][0][:4],
        'latest': lb,
        'hiMonth': sum(x > v for x in same) + 1,
        'loMonth': sum(x < v for x in same) + 1,
        'nMonth': len(same),
        'hiAll': sum(x > v for x in allv) + 1,
        'loAll': sum(x < v for x in allv) + 1,
        'nAll': len(allv),
    }


def nmme_dirs(model: str) -> list[str]:
    html = http_get(f'{NMME}/{model}/').text
    return sorted(set(re.findall(r'href="(\d{10})/"', html)))


def nmme_targets(ds) -> list[tuple[int, int]]:
    out = []
    for t in np.asarray(ds['target'][:]):
        k = int(math.floor(float(t) + 1e-6))
        out.append((1960 + k // 12, k % 12 + 1))
    return out


def to_ersst_grid(field: np.ndarray) -> np.ndarray:
    """(..., 181, 360) 1-degree (90N first, lon 0..359) -> (..., 89, 180) ERSST points."""
    return field[..., 2:179:2, 0:360:2]


def seasonal_forecasts(cache: Path, clim: np.ndarray, patterns: dict) -> dict:
    import netCDF4

    d = nmme_dirs(NMME_MEMBERS_MODEL)[-1]
    yyyymm = d[:6]
    fname = f'{NMME_MEMBERS_MODEL}.tmpsfc.{yyyymm}.anom.nc'
    path = download(f'{NMME}/{NMME_MEMBERS_MODEL}/{d}/{fname}', cache / 'nmme' / fname)
    with netCDF4.Dataset(path) as ds:
        targets = nmme_targets(ds)
        raw = ds['fcst'][:]
        f = np.asarray(raw.filled(np.nan) if hasattr(raw, 'filled') else raw)
    f = to_ersst_grid(f.astype(np.float64))  # (members, leads, 89, 180)
    f[np.abs(f) > 1e10] = np.nan
    for k, (_, m) in enumerate(targets):
        f[:, k][:, ~ocean_mask(clim, m)] = np.nan
    idx = compute_indices(f, patterns)  # each (members, leads)
    members = {k: [rlist(row) for row in idx[k]] for k in SST_KEYS}
    mean = {k: rlist(np.nanmean(idx[k], axis=0)) for k in SST_KEYS}
    log(f'CFSv2 {yyyymm}: {f.shape[0]} members x {f.shape[1]} months {ym_str(targets[0])}..{ym_str(targets[-1])}')

    models = {}
    for model in NMME_MEAN_MODELS:
        mname = f'{model}.tmpsfc.{yyyymm}.ENSMEAN.anom.nc'
        try:
            p = download(f'{NMME}/ENSMEAN/{d}/{mname}', cache / 'nmme' / mname)
            with netCDF4.Dataset(p) as ds:
                t = nmme_targets(ds)
                g = np.asarray(ds['fcst'][:], dtype=np.float64)
        except Exception as e:
            log(f'NMME {model} {yyyymm}: not available ({e.__class__.__name__})')
            continue
        g = to_ersst_grid(g)
        g[np.abs(g) > 1e10] = np.nan
        for k, (_, m) in enumerate(t):
            g[k][~ocean_mask(clim, m)] = np.nan
        gi = compute_indices(g, patterns)
        models[model] = {k: [rnd(gi[k][t.index(ym)]) if ym in t else None for ym in targets] for k in SST_KEYS}
    log(f'NMME model means: {", ".join(models)}')
    for old in (cache / 'nmme').glob('*.nc'):
        if f'.{yyyymm}.' not in old.name:
            old.unlink()  # previous months' forecasts

    return {
        'model': 'NCEP CFSv2',
        'source': 'NOAA CPC NMME real-time anomalies (vs 1991-2020 hindcasts)',
        'init': f'{yyyymm[:4]}-{yyyymm[4:]}',
        'months': [ym_str(t) for t in targets],
        'members': members,
        'mean': mean,
        'models': models,
    }


def official_block() -> dict:
    """Official series trimmed to the last OFFICIAL_MONTHS months (each on its own axis)."""
    raw = official.collect()
    monthly = {}
    for key, s in raw['monthly'].items():
        months = sorted(s['values'])[-OFFICIAL_MONTHS:]
        monthly[key] = {
            'name': s['name'],
            'source': s['source'],
            'months': months,
            'values': [rnd(s['values'][m]) for m in months],
        }
        all_months = [m for m in sorted(s['values']) if m[:4] >= str(RECORD_START)]
        rec = record_ranks(all_months, [s['values'][m] for m in all_months])
        if rec:
            monthly[key]['record'] = rec
    return {'monthly': monthly, 'weekly': raw['weekly']}


# --------------------------------------------------------------------------------------
# CPC teleconnection indices (observed + GEFS) and GEFS-derived series
# --------------------------------------------------------------------------------------

def cpc_teleconnection(key: str) -> dict:
    obs_file, fc_file, col = TELE[key]
    rows = list(csv.DictReader(io.StringIO(http_get(f'{CPC_TELE}/{obs_file}').text)))
    obs = []
    for r in rows:
        try:
            v = float(r[f'{col}_index_cdas'])
        except (ValueError, KeyError):
            continue
        if math.isfinite(v):
            obs.append((dt.date(int(r['year']), int(r['month']), int(r['day'])), v))
    obs = obs[-TELE_DAYS:]

    fc = list(csv.DictReader(io.StringIO(http_get(f'{CPC_TELE}/{fc_file}').text)))
    init = max(r['time'] for r in fc)
    latest = [r for r in fc if r['time'] == init]
    leads = sorted({int(r['lead']) for r in latest})
    mems = sorted({int(r['member']) for r in latest})
    grid = np.full((len(mems), len(leads)), np.nan)
    dates = [''] * len(leads)
    for r in latest:
        i = mems.index(int(r['member']))
        j = leads.index(int(r['lead']))
        grid[i, j] = float(r[f'{col}_index'])
        dates[j] = r['valid_time']
    log(f'{key.upper()}: obs through {obs[-1][0]}, GEFS init {init} ({len(mems)} members, {len(leads)} leads)')
    return {
        'obs': {'source': 'NOAA CPC (CDAS) daily index', 'dates': [d.isoformat() for d, _ in obs],
                'values': rlist([v for _, v in obs])},
        'forecast': {'model': 'GEFS', 'source': 'NOAA CPC GEFS ensemble index forecast', 'init': init,
                     'dates': dates, 'members': [rlist(row) for row in grid], 'mean': rlist(np.nanmean(grid, axis=0))},
    }


def running_mean(values: list, n: int) -> list:
    out = []
    for i in range(len(values)):
        w = [v for v in values[max(0, i - n + 1): i + 1] if v is not None]
        out.append(sum(w) / len(w) if len(w) >= n * 0.8 else None)
    return out


GEFS_SOURCES = {
    'aam': 'GEFS control 00Z analyses, anomaly vs NASA MERRA-2 1991-2020',
    'u50eq': 'GEFS control 00Z analyses, zonal-mean zonal wind 50 hPa, 10S-10N',
    'u10_60n': 'GEFS control 00Z analyses, zonal-mean zonal wind 10 hPa, 60N',
    'u50_60n': 'GEFS control 00Z analyses, zonal-mean zonal wind 50 hPa, 60N',
    't10cap': 'GEFS control 00Z analyses, 10 hPa temperature, 60-90N area mean',
    'z10w1': 'GEFS control 00Z analyses, wave-1 amplitude of 10 hPa height at 60N',
    'z10w2': 'GEFS control 00Z analyses, wave-2 amplitude of 10 hPa height at 60N',
    'vt100': 'GEFS control 00Z analyses, 45-day mean eddy heat flux [v*T*] at 100 hPa, 45-75N',
}


def gefs_series(cache: Path | None, pool: ThreadPoolExecutor) -> dict:
    res = aam.build(cache, pool, history_days=TELE_DAYS)
    out = {'tele': {}, 'hov': {}}
    for key, src in GEFS_SOURCES.items():
        hist = res['hist'][key]
        dates = [d.isoformat() for d, _ in hist]
        vals = [v for _, v in hist]
        members = res['members'][key]
        if key == 'vt100':
            # 45-day trailing mean, as NASA plots it: analyses, then each member's forecast
            hv = vals
            vals = running_mean(hv, 45)
            members = np.array([running_mean(hv[:-1] + list(row), 45)[-members.shape[1]:] for row in members], dtype=float)
        block = {
            'obs': {'source': src, 'dates': dates, 'values': rlist(vals)},
            'forecast': {'model': 'GEFS', 'source': 'GEFS 31-member ensemble, 00Z valid times', 'init': res['init'],
                         'dates': res['dates'], 'members': [rlist(row) for row in members],
                         'mean': rlist(np.nanmean(members, axis=0))},
        }
        if key == 'aam':
            block['sigma'] = res['sigma']
        out['tele'][key] = block

    # QBO height profile: analyses + ensemble-mean forecast
    q_hist = res['hist']['qbo']
    q_mean = np.nanmean(res['members']['qbo'], axis=0)  # (lead, level)
    out['hov']['qboGefs'] = {
        'name': 'Zonal-mean zonal wind 5S-5N (GEFS)',
        'source': 'GEFS control 00Z analyses, then the 31-member ensemble mean',
        'unit': 'm/s', 'axis': 'hPa', 'ys': aam.QBO_LEVELS,
        'times': [d.isoformat() for d, _ in q_hist] + res['dates'][1:],
        'values': [list(v) for _, v in q_hist] + [rlist(row) for row in q_mean[1:]],
        'forecastFrom': res['dates'][1],
    }
    # equatorial 850 hPa wind anomaly: westerly wind bursts
    w_hist = res['hist']['u850eq']
    w_mean = np.nanmean(res['members']['u850eq'], axis=0)
    out['hov']['wwb'] = {
        'name': '850 hPa zonal wind anomaly 5S-5N',
        'source': 'GEFS control 00Z analyses, then the ensemble mean; anomaly vs NCEP/NCAR R1 1991-2020',
        'unit': 'm/s', 'axis': 'lon', 'ys': [float(x) for x in aam.WWB_LONS],
        'times': [d.isoformat() for d, _ in w_hist] + res['dates'][1:],
        'values': [list(v) for _, v in w_hist] + [rlist(row) for row in w_mean[1:]],
        'forecastFrom': res['dates'][1],
    }
    return out


def nasa_references(cache: Path) -> dict:
    """NASA observed series drawn under the GEFS ones (with climatology bands)."""
    out = {}
    try:
        out['aam'] = {'reference': aam.nasa_aam_reference(cache, TELE_DAYS)}
    except Exception as e:
        log(f'!! NASA AAM failed: {e}')
    today = utcnow().date()
    for key in aam.OZONE_SERIES:
        try:
            ow = aam.ozone_watch(key, today)
        except Exception as e:
            log(f'!! Ozone Watch {key} failed: {e}')
            continue
        if not ow:
            continue
        cut = (today - dt.timedelta(days=TELE_DAYS)).isoformat()
        end = (today + dt.timedelta(days=20)).isoformat()
        o = [(d, v) for d, v in zip(ow['obs']['dates'], ow['obs']['values']) if d >= cut]
        c = [i for i, d in enumerate(ow['clim']['dates']) if cut <= d <= end]
        out[key] = {
            'reference': {'name': ow['name'], 'source': 'NASA Ozone Watch', 'dates': [d for d, _ in o],
                          'values': [v for _, v in o]},
            'refForecast': {'name': 'GEOS-FP forecast (NASA)', 'dates': ow['fcst']['dates'],
                            'values': ow['fcst']['values']},
            'climBand': {'name': '1979-2026 mean, 10-90 % (NASA MERRA-2)',
                         'dates': [ow['clim']['dates'][i] for i in c], 'mean': [ow['clim']['mean'][i] for i in c],
                         'p10': [ow['clim']['p10'][i] for i in c], 'p90': [ow['clim']['p90'][i] for i in c]},
        }
    return out


def ocean_dynamics(cache: Path) -> dict:
    out = {'official': {}, 'hov': {}}
    for name, fn in (('wwv', ocean_dyn.wwv),):
        r = safe(name, fn)
        if r:
            out['official'][name] = r
    out['official'].update(safe('heat content', ocean_dyn.heat_content) or {})
    k = safe('GODAS Kelvin waves', ocean_dyn.kelvin, cache)
    if k:
        out['hov']['kelvin'] = k
    q = safe('Singapore QBO', ocean_dyn.singapore_qbo)
    if q:
        out['hov']['qboSing'] = q
    return out


# --------------------------------------------------------------------------------------
# Main
# --------------------------------------------------------------------------------------

def aam_validation(block: dict | None) -> dict | None:
    """GEFS AAM analyses vs NASA's observed AAM over their common days."""
    if not block or not block.get('reference'):
        return None
    ref = dict(zip(block['reference']['dates'], block['reference']['values']))
    pairs = [(v, ref[d]) for d, v in zip(block['obs']['dates'], block['obs']['values']) if v is not None and d in ref]
    if len(pairs) < 30:
        return None
    a = np.array(pairs)
    return {'aam_vs_nasa': round(float(np.corrcoef(a.T)[0, 1]), 3), 'aam_bias_nasa': round(float((a[:, 0] - a[:, 1]).mean()), 2),
            'aam_n_nasa': len(pairs)}


def safe(name: str, fn, *args):
    """Run one section; a failing source must not take the others down."""
    try:
        return fn(*args)
    except Exception as e:
        log(f'!! {name} failed: {e.__class__.__name__}: {e}')
        return None


def run(out_path: Path, cache: Path, workers: int = 24, skip_gefs: bool = False) -> dict:
    cache.mkdir(parents=True, exist_ok=True)
    patterns = load_patterns()

    monthly, clim = monthly_obs(cache, patterns)
    off = safe('official', official_block) or {'monthly': {}, 'weekly': {}}
    data = {
        'version': 2,
        'generated': utcnow().strftime('%Y-%m-%dT%H:%MZ'),
        'daily': safe('daily SST', daily_sst.build, cache, DAILY_DAYS),
        'weekly': off['weekly'],
        'monthly': monthly,
        'official': off['monthly'],
        'seasonal': safe('CFSv2 / NMME', seasonal_forecasts, cache, clim, patterns),
        'tele': {},
        'validation': json.loads(Path(__file__).with_name('patterns.json').read_text()).get('validation'),
    }
    for key in TELE:
        data['tele'][key] = safe(key, cpc_teleconnection, key)
    data['hov'] = {}
    dyn = ocean_dynamics(cache)
    data['official'].update(dyn['official'])
    data['hov'].update(dyn['hov'])
    if not skip_gefs:
        with ThreadPoolExecutor(workers) as pool:
            g = safe('GEFS AAM / QBO / vortex', gefs_series, cache, pool) or {}
        data['tele'].update(g.get('tele', {}))
        data['hov'].update(g.get('hov', {}))
    data['notes'] = safe('expert commentary', commentary.build, cache) or []
    data['eli'] = safe('ENSO Longitude Index', eli.build)
    sec = safe('GODAS depth section', ocean_section.build, cache)
    if sec:
        sec_path = out_path.parent / 'section.json'
        sec_path.parent.mkdir(parents=True, exist_ok=True)
        sec_path.write_text(json.dumps(sec, separators=(',', ':'), allow_nan=False))
        log(f'wrote {sec_path} ({sec_path.stat().st_size / 1024:.1f} kB)')
        data['section'] = ocean_section.summary(sec)
    else:
        data['section'] = None
    refs = safe('NASA references', nasa_references, cache) or {}
    for key, extra in refs.items():
        if data['tele'].get(key):
            data['tele'][key].update(extra)
    aam_check = aam_validation(data['tele'].get('aam'))
    if aam_check:
        data['validation'] = {**(data['validation'] or {}), **aam_check}

    # keep the last values of any section that failed this time
    if out_path.exists():
        try:
            old = json.loads(out_path.read_text())
            if old.get('version') == 2:
                for k in ('daily', 'seasonal', 'weekly', 'official', 'eli', 'section'):
                    if not data[k] and old.get(k):
                        data[k] = old[k]
                for k, v in (old.get('official') or {}).items():
                    data['official'].setdefault(k, v)
                for k, v in (old.get('hov') or {}).items():
                    if not data['hov'].get(k) and v:
                        data['hov'][k] = v
                # commentary of a source that failed this time (e.g. a site refusing us)
                fresh = {n['id'].rsplit('-', 1)[0] for n in data['notes']}
                for n in old.get('notes') or []:
                    if n['id'].rsplit('-', 1)[0] not in fresh:
                        data['notes'].append(n)
                for k, v in (old.get('tele') or {}).items():
                    if not data['tele'].get(k) and v:
                        data['tele'][k] = v
        except Exception:
            pass

    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(data, separators=(',', ':'), allow_nan=False))
    log(f'wrote {out_path} ({out_path.stat().st_size / 1024:.1f} kB)')
    return data


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('--out', type=Path, default=Path('public/modes.json'))
    p.add_argument('--cache', type=Path, default=Path('.cache'))
    p.add_argument('--workers', type=int, default=24)
    p.add_argument('--skip-gefs', '--skip-aam', dest='skip_gefs', action='store_true',
                   help='skip the GEFS AAM / QBO / polar vortex section (slow)')
    args = p.parse_args()
    run(args.out, args.cache, args.workers, args.skip_gefs)


if __name__ == '__main__':
    main()
