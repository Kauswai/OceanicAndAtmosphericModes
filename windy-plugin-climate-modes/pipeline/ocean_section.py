"""Equatorial Pacific depth-longitude section of ocean temperature (upper-ocean heat content).

Anomalies: NOAA CPC GODAS pentad equatorial file (5S-5N, 120E-80W, 0-459 m, vs 1991-2020).
Full temperature (for the 20 degC isotherm) = anomaly + a 1991-2020 GODAS monthly
climatology built once from NOAA PSL's GODAS potential temperature (OPeNDAP subset) with
`python ocean_section.py --clim` and stored in godas_clim.npz.

Output (section.json, loaded by the plugin only when the section is opened):
  lons (2 deg), depths (m), dates (pentads, last `days` days), anom[t][z][x] in 0.1 degC,
  d20[t][x] and d20clim[t][x] in m (20 degC isotherm depth now and for the date's climatology).
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import re
import struct
import sys
from pathlib import Path

import numpy as np

from common import download, http_get, log, utcnow

GODAS_EQ = 'https://ftp.cpc.ncep.noaa.gov/godas/pentad_PacEQ/GODAS_pentad_EQ_anom_{year}.nc'
PSL = 'https://psl.noaa.gov/thredds/dodsC/Datasets/godas/pottmp.{year}.nc'
# PSL GODAS grid: lat[209..238] = 4.83S..4.83N, lon[120..279] = 120.5E..279.5E, level[0..27] = 5..459 m
LAT = (209, 238)
LON = (120, 279)
NLEV = 28
CLIM_FILE = Path(__file__).with_name('godas_clim.npz')
CLIM_YEARS = (1991, 2020)


def _dods_array(raw: bytes, n: int) -> np.ndarray:
    i = raw.index(b'\nData:\n') + 7
    a, b = struct.unpack('>II', raw[i:i + 8])
    if a != b or a != n:
        raise ValueError(f'unexpected DAP length {a}/{b}, wanted {n}')
    return np.frombuffer(raw, dtype='>f4', count=n, offset=i + 8).astype(np.float64)


def build_clim() -> None:
    """Monthly 1991-2020 climatology, 5S-5N mean: (12, 28 levels, 160 lons), degC."""
    nlat, nlon = LAT[1] - LAT[0] + 1, LON[1] - LON[0] + 1
    acc = np.zeros((12, NLEV, nlon))
    cnt = np.zeros((12, NLEV, nlon))
    for y in range(CLIM_YEARS[0], CLIM_YEARS[1] + 1):
        url = PSL.format(year=y) + f'.dods?pottmp[0:1:11][0:1:{NLEV - 1}][{LAT[0]}:1:{LAT[1]}][{LON[0]}:1:{LON[1]}]'
        log(f'GODAS clim {y}')
        x = _dods_array(http_get(url, timeout=600).content, 12 * NLEV * nlat * nlon).reshape(12, NLEV, nlat, nlon)
        x[np.abs(x) > 1e5] = np.nan
        x = np.nanmean(x, axis=2) - 273.15  # 5S-5N mean, K -> degC
        ok = np.isfinite(x)
        acc += np.where(ok, x, 0)
        cnt += ok
    clim = np.where(cnt > 0, acc / np.maximum(cnt, 1), np.nan)
    lons = 0.5 + np.arange(LON[0], LON[1] + 1)
    depths = np.array([5, 15, 25, 35, 45, 55, 65, 75, 85, 95, 105, 115, 125, 135, 145, 155, 165, 175, 185, 195,
                       205, 215, 225, 238, 262, 303, 366, 459], float)
    np.savez_compressed(CLIM_FILE, clim=clim.astype(np.float32), lons=lons, depths=depths)
    log(f'wrote {CLIM_FILE}')


def _clim_at(clim: np.ndarray, d: dt.date) -> np.ndarray:
    """Linear interpolation between mid-month climatologies."""
    mid = [dt.date(d.year, m, 15) for m in range(1, 13)]
    if d < mid[0]:
        a, b, da, db = 11, 0, dt.date(d.year - 1, 12, 15), mid[0]
    elif d >= mid[11]:
        a, b, da, db = 11, 0, mid[11], dt.date(d.year + 1, 1, 15)
    else:
        a = max(i for i in range(12) if mid[i] <= d)
        b, da, db = a + 1, mid[a], mid[a + 1]
    w = (d - da).days / (db - da).days
    return (1 - w) * clim[a] + w * clim[b]


def isotherm(temp: np.ndarray, depths: np.ndarray, t0: float = 20.0) -> np.ndarray:
    """Depth of the t0 isotherm for each column of temp (z, x); NaN if not crossed."""
    out = np.full(temp.shape[1], np.nan)
    for j in range(temp.shape[1]):
        col = temp[:, j]
        for k in range(len(depths) - 1):
            a, b = col[k], col[k + 1]
            if np.isfinite(a) and np.isfinite(b) and a >= t0 > b:
                out[j] = depths[k] + (a - t0) / (a - b) * (depths[k + 1] - depths[k])
                break
    return out


def build(cache: Path, days: int = 365) -> dict:
    import netCDF4

    c = np.load(CLIM_FILE)
    clim, clons = c['clim'].astype(float), c['lons']
    year = utcnow().year
    dates, anoms = [], []
    lon = depths = None
    for y in (year - 1, year):
        dest = cache / 'godas' / f'eq_{y}.nc'
        try:
            path = download(GODAS_EQ.format(year=y), dest, 24 if y == year else None)
        except Exception as e:
            log(f'GODAS {y}: {e}')
            continue
        with netCDF4.Dataset(path) as ds:
            depths = np.asarray(ds['lev'][:], float)
            lat = np.asarray(ds['lat'][:], float)
            lon = np.asarray(ds['lon'][:], float)
            t = ds['time']
            m = re.match(r'(\w+) since (\d{4})-(\d{2})-(\d{2})', t.units)
            unit = {'minutes': 60, 'hours': 3600, 'days': 86400}[m.group(1)]
            t0 = dt.datetime(int(m.group(2)), int(m.group(3)), int(m.group(4)))
            tv = np.asarray(t[:], float)
            x = np.ma.filled(ds['tempanom'][:], np.nan).astype(float)  # (time, lev, lat, lon)
        sel = np.abs(lat) <= 5
        with np.errstate(invalid='ignore'):
            x = np.nanmean(x[:, :, sel, :], axis=2)  # (time, lev, lon)
        for k in range(len(tv)):
            if np.isfinite(x[k]).any():
                dates.append((t0 + dt.timedelta(seconds=tv[k] * unit)).date())
                anoms.append(x[k])
    if not dates:
        raise RuntimeError('no GODAS pentads')
    cut = dates[-1] - dt.timedelta(days=days)
    keep = [i for i, d in enumerate(dates) if d >= cut]
    nz = min(len(depths), clim.shape[1])
    # 2 degree bins on the GODAS EQ grid (119.5..280.5)
    nb = len(lon) // 2
    blon = lon[: nb * 2].reshape(nb, 2).mean(axis=1)
    out_a, out_d, out_c = [], [], []
    for i in keep:
        a = anoms[i][:nz]  # (z, lon)
        cl = _clim_at(clim, dates[i])[:nz]
        cl_on = np.array([np.interp(lon, clons, cl[z], left=np.nan, right=np.nan) for z in range(nz)])
        full = cl_on + a
        ab = np.nanmean(a[:, : nb * 2].reshape(nz, nb, 2), axis=2)
        fb = np.nanmean(full[:, : nb * 2].reshape(nz, nb, 2), axis=2)
        cb = np.nanmean(cl_on[:, : nb * 2].reshape(nz, nb, 2), axis=2)
        out_a.append([[None if not np.isfinite(v) else int(round(v * 10)) for v in row] for row in ab])
        out_d.append([None if not np.isfinite(v) else int(round(v)) for v in isotherm(fb, depths[:nz])])
        out_c.append([None if not np.isfinite(v) else int(round(v)) for v in isotherm(cb, depths[:nz])])
    log(f'GODAS section: {len(keep)} pentads to {dates[keep[-1]]}')
    return {
        'name': 'Equatorial Pacific temperature anomaly, 5S-5N, 0-459 m',
        'source': 'NOAA CPC GODAS pentads (anomaly vs 1991-2020); 20 °C isotherm from anomaly + '
                  'GODAS 1991-2020 monthly climatology (NOAA PSL)',
        'unit': '°C',
        'scale': 0.1,
        'lons': [round(float(v), 1) for v in blon],
        'depths': [round(float(v), 1) for v in depths[:nz]],
        'dates': [dates[i].isoformat() for i in keep],
        'anom': out_a,
        'd20': out_d,
        'd20clim': out_c,
    }


def summary(sec: dict) -> dict:
    """Latest pentad, for the card in modes.json."""
    i = len(sec['dates']) - 1
    best = (-1e9, 0.0, 0.0)
    for k, row in enumerate(sec['anom'][i]):
        for j, v in enumerate(row):
            if v is not None and v * sec['scale'] > best[0]:
                best = (v * sec['scale'], sec['lons'][j], sec['depths'][k])

    def d20diff(a: float, b: float):
        xs = [d - c for lon, d, c in zip(sec['lons'], sec['d20'][i], sec['d20clim'][i])
              if a <= lon <= b and d is not None and c is not None]
        return round(sum(xs) / len(xs)) if xs else None

    return {'date': sec['dates'][i], 'max': round(best[0], 1), 'maxLon': best[1], 'maxDepth': best[2],
            'd20West': d20diff(120, 180), 'd20East': d20diff(220, 280)}


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    ap = argparse.ArgumentParser()
    ap.add_argument('--clim', action='store_true', help='rebuild godas_clim.npz')
    ap.add_argument('--cache', default='.cache')
    ap.add_argument('--out')
    a = ap.parse_args()
    if a.clim:
        build_clim()
    else:
        s = build(Path(a.cache))
        if a.out:
            Path(a.out).write_text(json.dumps(s, separators=(',', ':')), encoding='utf-8')
        last = len(s['dates']) - 1
        print(s['dates'][last], 'd20', s['d20'][last][::8], 'clim', s['d20clim'][last][::8])
