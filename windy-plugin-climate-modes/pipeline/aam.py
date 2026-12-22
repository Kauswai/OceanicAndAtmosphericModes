"""
GEFS circulation diagnostics: global relative atmospheric angular momentum (AAM), the
QBO wind profile, the stratospheric polar vortex and the equatorial 850 hPa wind.

    M_r = (2 pi a^3 / g) * integral_p integral_phi [u] cos^2(phi) dphi dp

on the 12 GEFS pgrb2a pressure levels (1000-10 hPa). The anomaly is taken against NASA's
MERRA-2 1991-2020 daily climatology of the relative AAM (motion term H3), after a fixed
GEFS-minus-MERRA-2 offset; both are fitted by calibrate_aam.py.

Each GEFS file is reduced to a handful of numbers (cached per file):
  aam       relative AAM (kg m2 s-1)
  u50eq     zonal-mean u, 50 hPa, 10S-10N            (QBO index, m/s)
  qbo       zonal-mean u, 5S-5N, at QBO_LEVELS        (QBO height profile)
  u10_60n   zonal-mean u, 10 hPa, 60N                 (polar vortex)
  u50_60n   zonal-mean u, 50 hPa, 60N                 (lower-stratosphere vortex)
  t10cap    area-mean T, 10 hPa, 60-90N               (polar cap temperature, K)
  z10w1/2   wave-1 / wave-2 amplitude of 10 hPa height at 60N (m)
  vt100     zonal-mean eddy heat flux [v*T*], 100 hPa, area mean 45-75N (K m/s)
  u850eq    u at 850 hPa, 5S-5N, 2.5 degree longitude bins over 120E-80W (m/s)
"""
from __future__ import annotations

import datetime as dt
import json
import os
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import requests

from common import http_get, log, session, utcnow

A = 6.371e6
G = 9.80665
LEVELS = [1000, 925, 850, 700, 500, 400, 300, 250, 200, 100, 50, 10]  # hPa, pgrb2a
QBO_LEVELS = [100, 70, 50, 30, 20, 10, 7, 5, 3, 2, 1]  # hPa
B_LEVELS = [70, 30, 20, 7, 5, 3, 2, 1]  # extra u levels from pgrb2b
SIGMA = 1.23e25  # std of daily relative AAM anomalies (MERRA-2 1991-2020)
UNIT = 1e25
WWB_LONS = np.arange(120.0, 280.1, 2.5)  # 120E .. 80W

GEFS = 'https://noaa-gefs-pds.s3.amazonaws.com'
GEFS_MEMBERS = ['gec00'] + [f'gep{i:02d}' for i in range(1, 31)]
R1_LEVELS = [1000, 925, 850, 700, 600, 500, 400, 300, 250, 200, 150, 100, 70, 50, 30, 20, 10]
CALIBRATION_PATH = Path(__file__).with_name('aam_calibration.json')
CACHE_TAG = 'v3'

SCALARS = ['aam', 'u50eq', 'u10_60n', 'u50_60n', 't10cap', 'z10w1', 'z10w2', 'vt100']
PROFILES = ['qbo', 'u850eq']


def aam_from_zonal_mean(ubar: np.ndarray, lats: np.ndarray, levels=LEVELS) -> float:
    """ubar: (nlev, nlat) zonal-mean u (m/s); lats in degrees; levels in hPa."""
    phi = np.deg2rad(lats)
    order = np.argsort(phi)
    lat_int = np.trapezoid(ubar[:, order] * np.cos(phi[order]) ** 2, phi[order], axis=1)  # (nlev,)
    p = np.array(levels, dtype=float) * 100.0
    o = np.argsort(p)
    return float(2 * np.pi * A**3 / G * np.trapezoid(lat_int[o], p[o]))


def harmonic(coef: list[float], day: dt.date) -> float:
    """Mean + harmonics: coef = [c0, a1, b1, a2, b2, ...] on day-of-year / 365.25."""
    x = (day.timetuple().tm_yday - 1) / 365.25 * 2 * np.pi
    v = coef[0]
    for k in range(1, (len(coef) - 1) // 2 + 1):
        v += coef[2 * k - 1] * np.cos(k * x) + coef[2 * k] * np.sin(k * x)
    return float(v)


def fit_harmonics(doy: np.ndarray, y: np.ndarray, n: int) -> list[float]:
    """Least-squares mean + n harmonics; doy may be fractional (1 = 1 Jan)."""
    x = (np.asarray(doy, float) - 1) / 365.25 * 2 * np.pi
    cols = [np.ones_like(x)]
    for k in range(1, n + 1):
        cols += [np.cos(k * x), np.sin(k * x)]
    return [float(c) for c in np.linalg.lstsq(np.array(cols).T, np.asarray(y, float), rcond=None)[0]]


# --------------------------------------------------------------------------------------
# GEFS reading
# --------------------------------------------------------------------------------------

_grib_lock = threading.Lock()


def decode_grib(buf: bytes) -> np.ndarray:
    import eccodes

    with _grib_lock:
        gid = eccodes.codes_new_from_message(buf)
        try:
            ni = eccodes.codes_get(gid, 'Ni')
            nj = eccodes.codes_get(gid, 'Nj')
            vals = eccodes.codes_get_values(gid).reshape(nj, ni)
            if eccodes.codes_get(gid, 'jScansPositively'):
                vals = vals[::-1]
        finally:
            eccodes.codes_release(gid)
    return vals  # (361, 720): 90N -> 90S, 0E eastward


def gefs_url(init: dt.datetime, member: str, fhour: int, part: str = 'a') -> str:
    d = init.strftime('%Y%m%d')
    h = init.strftime('%H')
    return f'{GEFS}/gefs.{d}/{h}/atmos/pgrb2{part}p5/{member}.t{h}z.pgrb2{part}.0p50.f{fhour:03d}'


def gefs_exists(init: dt.datetime, member: str, fhour: int) -> bool:
    try:
        return session().head(gefs_url(init, member, fhour) + '.idx', timeout=30).status_code == 200
    except requests.RequestException:
        return False


def read_fields(url: str, keys: list[str]) -> dict[str, np.ndarray]:
    """Fetch only the wanted GRIB messages ('UGRD:50 mb') of one file by byte range."""
    idx = http_get(url + '.idx').text.splitlines()
    offsets = [int(line.split(':')[1]) for line in idx]
    out = {}
    for key in keys:
        pos = next(i for i, line in enumerate(idx) if f':{key}:' in line)
        end = offsets[pos + 1] - 1 if pos + 1 < len(offsets) else ''
        for _ in range(4):
            buf = http_get(url, headers={'Range': f'bytes={offsets[pos]}-{end}'}).content
            if buf[:4] == b'GRIB' and buf[-4:] == b'7777':
                break
            time.sleep(2)
        else:
            raise RuntimeError(f'Incomplete GRIB message {url} {key}')
        out[key] = decode_grib(buf)
    return out


LATS = np.linspace(90, -90, 361)
COSLAT = np.cos(np.deg2rad(LATS))


def band_mean(field_or_zm: np.ndarray, lat0: float, lat1: float) -> np.ndarray | float:
    """cos-weighted mean over lat0..lat1 of a zonal mean (361,) or a (361, nlon) field."""
    sel = (LATS >= lat0) & (LATS <= lat1)
    w = COSLAT[sel]
    x = field_or_zm[sel]
    return (x * (w[:, None] if x.ndim == 2 else w)).sum(axis=0) / w.sum()


def reduce_fields(a: dict[str, np.ndarray], b: dict[str, np.ndarray]) -> dict:
    ubar = {lv: a[f'UGRD:{lv} mb'].mean(axis=1) for lv in LEVELS}
    ubar.update({lv: b[f'UGRD:{lv} mb'].mean(axis=1) for lv in B_LEVELS})
    row60 = 60  # 90N - 60 * 0.5 = 60N
    z = a['HGT:10 mb'][row60]
    spec = np.fft.rfft(z) / len(z)
    v, t = a['VGRD:100 mb'], a['TMP:100 mb']
    vt = ((v - v.mean(axis=1, keepdims=True)) * (t - t.mean(axis=1, keepdims=True))).mean(axis=1)
    u850 = band_mean(a['UGRD:850 mb'], -5, 5)  # (720,) at 0, 0.5, ... 359.5E
    bins = [float(u850[(np.abs(((np.arange(720) * 0.5) - lon + 180) % 360 - 180) <= 1.25)].mean()) for lon in WWB_LONS]
    return {
        'aam': aam_from_zonal_mean(np.array([ubar[lv] for lv in LEVELS]), LATS),
        'u50eq': float(band_mean(ubar[50], -10, 10)),
        'qbo': [round(float(band_mean(ubar[lv], -5, 5)), 2) for lv in QBO_LEVELS],
        'u10_60n': float(ubar[10][row60]),
        'u50_60n': float(ubar[50][row60]),
        't10cap': float(band_mean(a['TMP:10 mb'].mean(axis=1), 60, 90)),
        'z10w1': float(2 * abs(spec[1])),
        'z10w2': float(2 * abs(spec[2])),
        'vt100': float(band_mean(vt, 45, 75)),
        'u850eq': [round(x, 2) for x in bins],
    }


A_KEYS = [f'UGRD:{lv} mb' for lv in LEVELS] + ['TMP:10 mb', 'HGT:10 mb', 'VGRD:100 mb', 'TMP:100 mb']
B_KEYS = [f'UGRD:{lv} mb' for lv in B_LEVELS]


class GefsReader:
    """Diagnostics of one GEFS file, cached as a small JSON per file."""

    def __init__(self, cache_dir: Path | None):
        self.cache_dir = cache_dir
        if cache_dir:
            cache_dir.mkdir(parents=True, exist_ok=True)

    def _cache(self, init: dt.datetime, member: str, fhour: int) -> Path | None:
        return self.cache_dir / f'{init:%Y%m%d%H}_{member}_f{fhour:03d}.{CACHE_TAG}.json' if self.cache_dir else None

    def aam(self, init: dt.datetime, member: str, fhour: int) -> float:
        return self.stats(init, member, fhour)['aam']

    def stats(self, init: dt.datetime, member: str, fhour: int) -> dict:
        cf = self._cache(init, member, fhour)
        if cf and cf.exists():
            return json.loads(cf.read_text())
        a = read_fields(gefs_url(init, member, fhour, 'a'), A_KEYS)
        b = read_fields(gefs_url(init, member, fhour, 'b'), B_KEYS)
        value = reduce_fields(a, b)
        if cf:
            tmp = cf.with_suffix('.tmp')
            tmp.write_text(json.dumps(value))
            os.replace(tmp, cf)
        return value

    def prune(self, keep_days: int = 200):
        if not self.cache_dir:
            return
        cutoff = utcnow() - dt.timedelta(days=keep_days)
        for f in self.cache_dir.glob('*.json'):
            if not f.name.endswith(f'.{CACHE_TAG}.json'):
                f.unlink()  # older cache formats
                continue
            try:
                if dt.datetime.strptime(f.name[:10], '%Y%m%d%H') < cutoff:
                    f.unlink()
            except ValueError:
                pass


AamReader = GefsReader  # old name


def latest_init(max_lead: int) -> dt.datetime:
    now = utcnow()
    day = dt.datetime(now.year, now.month, now.day)
    for back in range(4):
        init = day - dt.timedelta(days=back)
        if gefs_exists(init, GEFS_MEMBERS[-1], max_lead):
            return init
    raise RuntimeError('No complete GEFS 00Z run found in the last 4 days')


def load_calibration() -> dict:
    if CALIBRATION_PATH.exists():
        return json.loads(CALIBRATION_PATH.read_text())
    return {}


def build(cache: Path | None, pool: ThreadPoolExecutor, history_days: int = 120, lead_days: int = 16) -> dict:
    reader = GefsReader(cache / 'aam' if cache else None)
    cal = load_calibration()
    offset = cal.get('offset', 0.0)
    clim = cal['aam_clim']  # MERRA-2 harmonics
    wwb_clim = cal.get('u850eq_clim')  # per longitude: harmonics

    init = latest_init(24 * lead_days)
    d0 = init.date()
    log(f'GEFS: init {init:%Y-%m-%d %HZ}, {history_days} analysis days, {lead_days} lead days')

    def transform(key: str, day: dt.date, st: dict):
        v = st[key]
        if key == 'aam':
            return (v - offset - harmonic(clim, day)) / UNIT
        if key == 'u850eq' and wwb_clim:
            return [round(x - harmonic(c, day), 2) for x, c in zip(v, wwb_clim)]
        return v

    hist_days = [d0 - dt.timedelta(days=k) for k in range(history_days, 0, -1)]
    hist_jobs = {d: pool.submit(reader.stats, dt.datetime(d.year, d.month, d.day), 'gec00', 0) for d in hist_days + [d0]}
    fc_days = [d0 + dt.timedelta(days=k) for k in range(lead_days + 1)]
    fc_jobs = {(m, k): pool.submit(reader.stats, init, m, 24 * k) for m in GEFS_MEMBERS for k in range(1, lead_days + 1)}

    keys = SCALARS + PROFILES
    hist = {k: [] for k in keys}
    for d in hist_days + [d0]:
        try:
            st = hist_jobs[d].result()
        except Exception as e:  # a missing analysis should not kill the run
            log(f'GEFS analysis {d} failed: {e}')
            continue
        for k in keys:
            hist[k].append((d, transform(k, d, st)))
    try:
        a0 = hist_jobs[d0].result()
    except Exception as e:
        log(f'GEFS control analysis {d0} unavailable ({e}); trying gep01 f000')
        a0 = reader.stats(init, GEFS_MEMBERS[1], 0)
    members = {k: [] for k in keys}
    for m in GEFS_MEMBERS:
        sts = [fc_jobs[(m, k)].result() for k in range(1, lead_days + 1)]
        for key in keys:
            members[key].append([transform(key, d0, a0)] + [transform(key, fc_days[k + 1], st) for k, st in enumerate(sts)])
    reader.prune()
    return {
        'init': init.strftime('%Y-%m-%dT%H:%MZ'),
        'dates': [d.isoformat() for d in fc_days],
        'sigma': cal.get('sigma', SIGMA) / UNIT,
        'hist': hist,
        'members': {k: np.array(v, dtype=float) for k, v in members.items()},
        'offset': offset,
    }


# --------------------------------------------------------------------------------------
# NASA references (MERRA-2 / GEOS-FP): AAM and the Ozone Watch stratosphere series
# --------------------------------------------------------------------------------------

NASA_AAM = 'https://earthrotation.sciencecloud.nasa.gov/earthrotation/aam/ser'
OZONE_WATCH = 'https://ozonewatch.gsfc.nasa.gov/meteorology/figures/merra2'


def nasa_aam_daily(text: str) -> dict[dt.date, float]:
    """Daily mean relative AAM (motion term H3, kg m2 s-1) from a NASA AAM series file."""
    v: dict[dt.date, list[float]] = {}
    for line in text.splitlines():
        if line.startswith('#') or len(line) < 20:
            continue
        t = line.split()
        try:
            d = dt.date(int(t[0][:4]), int(t[0][5:7]), int(t[0][8:10]))
            v.setdefault(d, []).append(float(t[11].replace('D', 'E')))
        except (ValueError, IndexError):
            continue
    return {d: float(np.mean(x)) for d, x in v.items() if len(x) >= 4}


def nasa_aam_reference(cache: Path, days: int) -> dict | None:
    """Observed AAM anomaly from NASA: MERRA-2 where available, then GEOS-FP adjusted to
    MERRA-2 over the last 365 overlapping days."""
    from common import download

    cal = load_calibration()
    m2 = nasa_aam_daily(download(f'{NASA_AAM}/aam_merra2.txt', cache / 'nasa_aam_merra2.txt', 12).read_text())
    fp = nasa_aam_daily(download(f'{NASA_AAM}/aam_geosfp.txt', cache / 'nasa_aam_geosfp.txt', 3).read_text())
    common_days = sorted(set(m2) & set(fp))[-365:]
    off = float(np.mean([fp[d] - m2[d] for d in common_days])) if common_days else 0.0
    end = max(fp) if fp else max(m2)
    out = []
    for k in range(days, -1, -1):
        d = end - dt.timedelta(days=k)
        v = m2.get(d)
        if v is None and d in fp:
            v = fp[d] - off
        if v is not None:
            out.append((d, (v - harmonic(cal['aam_clim'], d)) / UNIT))
    log(f'NASA AAM: MERRA-2 to {max(m2)}, GEOS-FP to {end}, FP-M2 offset {off / UNIT:.3f}e25')
    return {'name': 'NASA AAM (MERRA-2, then GEOS-FP)', 'source': 'NASA GSFC earth rotation AAM series',
            'dates': [d.isoformat() for d, _ in out], 'values': [round(v, 3) for _, v in out]}


OZONE_SERIES = {
    # key: (folder, file stem, name)
    'u10_60n': ('wind', 'u60n_10', 'NASA MERRA-2 / GEOS-FP'),
    'u50_60n': ('wind', 'u60n_50', 'NASA MERRA-2 / GEOS-FP'),
    't10cap': ('temperature', 't60_90n_10', 'NASA MERRA-2 / GEOS-FP'),
    'vt100': ('heat_flux', 'vt45_75-45n_100', 'NASA MERRA-2 / GEOS-FP, 45-day mean'),
}


def ozone_watch(key: str, today: dt.date) -> dict | None:
    """NASA Ozone Watch daily series with its 1979-2026 climatology (mean, 10 / 90 %).
    A file covers one NH season, Jul .. Jun."""
    folder, stem, name = OZONE_SERIES[key]
    season = today.year if today.month >= 7 else today.year - 1
    rows = []
    for yr in (season - 1, season):
        try:
            text = http_get(f'{OZONE_WATCH}/{folder}/{stem}_{yr}_merra2.txt').text
        except Exception as e:
            log(f'Ozone Watch {stem} {yr}: {e}')
            continue
        for line in text.splitlines():
            p = line.split()
            if len(p) >= 10 and len(p[0]) == 10 and p[0][4] == '-':
                try:
                    rows.append((p[0], *[float(x) for x in p[1:10]]))
                except ValueError:
                    pass
    if not rows:
        return None
    rows.sort()
    # Date Data Min 10% 30% Mean 70% 90% Max Fcst
    obs = [(r[0], r[1]) for r in rows if r[1] > -9000 and r[9] == 0]
    fc = [(r[0], r[1]) for r in rows if r[1] > -9000 and r[9] > 0]
    return {
        'name': name,
        'obs': {'dates': [d for d, _ in obs], 'values': [round(v, 2) for _, v in obs]},
        'fcst': {'dates': [d for d, _ in fc], 'values': [round(v, 2) for _, v in fc]},
        'clim': {'dates': [r[0] for r in rows], 'mean': [r[5] for r in rows], 'p10': [r[3] for r in rows],
                 'p90': [r[7] for r in rows]},
    }
