"""
ENSO ocean dynamics and the observed QBO profile.

  NOAA PMEL  warm water volume (WWV) above the 20 C isotherm, 5N-5S, 120E-80W, monthly
  NOAA CPC   equatorial upper-ocean (0-300 m) heat content index, monthly, from GODAS
  NOAA CPC   GODAS pentad temperature anomalies on the equatorial Pacific section, reduced
             to the 0-300 m mean, 2S-2N, by longitude: the Kelvin-wave Hovmoller
  KIT / FU Berlin  monthly zonal wind at Singapore (Canton / Gan before), 70-10 hPa
"""
from __future__ import annotations

import datetime as dt
import re
from pathlib import Path

import numpy as np

from common import download, http_get, log, utcnow

WWV_URL = 'https://www.pmel.noaa.gov/tao/wwv/data/wwv.dat'
HC_URL = 'https://www.cpc.ncep.noaa.gov/products/analysis_monitoring/ocean/index/heat_content_index.txt'
GODAS_EQ = 'https://ftp.cpc.ncep.noaa.gov/godas/pentad_PacEQ/GODAS_pentad_EQ_anom_{year}.nc'
QBO_URL = 'https://www.atmohub.kit.edu/data/qbo.dat'
QBO_LEVELS = [70, 50, 40, 30, 20, 15, 10]


def ym(y: int, m: int) -> str:
    return f'{y:04d}-{m:02d}'


def wwv() -> dict:
    months, values = [], []
    for line in http_get(WWV_URL).text.splitlines():
        p = line.split()
        if len(p) == 3 and re.fullmatch(r'\d{6}', p[0]):
            try:
                months.append(ym(int(p[0][:4]), int(p[0][4:])))
                values.append(round(float(p[2]) / 1e14, 2))
            except ValueError:
                pass
    log(f'WWV: {months[0]}..{months[-1]}')
    return {'name': 'Warm water volume anomaly (PMEL)', 'source': 'NOAA PMEL GTMBA', 'months': months,
            'values': values}


def heat_content() -> dict[str, dict]:
    """CPC 0-300 m equatorial temperature anomaly, three longitude ranges."""
    cols = {'hc_wide': (2, '130E-80W'), 'hc_dateline': (3, '160E-80W'), 'hc': (4, '180-100W')}
    rows = []
    for line in http_get(HC_URL).text.splitlines():
        p = line.split()
        if len(p) == 5 and p[0].isdigit():
            try:
                rows.append((ym(int(p[0]), int(p[1])), [float(x) for x in p[2:]]))
            except ValueError:
                pass
    log(f'Heat content: {rows[0][0]}..{rows[-1][0]}')
    return {
        key: {'name': f'Upper-ocean heat content {label} (CPC GODAS)', 'source': 'NOAA CPC',
              'months': [m for m, _ in rows], 'values': [round(v[col - 2], 2) for _, v in rows]}
        for key, (col, label) in cols.items()
    }


def kelvin(cache: Path, days: int = 365) -> dict:
    """0-300 m mean temperature anomaly, 2S-2N, 2 degree longitudes, last `days` days."""
    import netCDF4

    year = utcnow().year
    times, rows, lons = [], [], None
    for y in (year - 1, year):
        dest = cache / 'godas' / f'eq_{y}.nc'
        try:
            path = download(GODAS_EQ.format(year=y), dest, 24 if y == year else None)
        except Exception as e:
            log(f'GODAS {y}: {e}')
            continue
        with netCDF4.Dataset(path) as ds:
            lev = np.asarray(ds['lev'][:], float)
            lat = np.asarray(ds['lat'][:], float)
            lon = np.asarray(ds['lon'][:], float)
            t = ds['time']
            m = re.match(r'(\w+) since (\d{4})-(\d{2})-(\d{2})', t.units)
            unit = {'minutes': 60, 'hours': 3600, 'days': 86400}[m.group(1)]
            t0 = dt.datetime(int(m.group(2)), int(m.group(3)), int(m.group(4)))
            tv = np.asarray(t[:], float)
            x = np.ma.filled(ds['tempanom'][:], np.nan).astype(float)  # (time, lev, lat, lon)
        # layer thickness weights down to 300 m
        edges = np.concatenate([[0], (lev[1:] + lev[:-1]) / 2, [lev[-1]]])
        top, bot = edges[:-1], np.minimum(edges[1:], 300.0)
        w = np.clip(bot - top, 0, None)
        sel = np.abs(lat) <= 2
        w_b = w[None, :, None, None]
        valid = np.isfinite(x)
        w_sum = np.where(valid, w_b, 0.0).sum(axis=1)
        with np.errstate(invalid='ignore', divide='ignore'):
            prof = np.where(w_sum > 0, np.nansum(x * w_b, axis=1) / w_sum, np.nan)  # (time, lat, lon)
        prof = np.nanmean(prof[:, sel, :], axis=1)  # (time, lon)
        # 2 degree bins
        nb = len(lon) // 2
        prof = np.nanmean(prof[:, : nb * 2].reshape(len(tv), nb, 2), axis=2)
        lons = np.round(lon[: nb * 2].reshape(nb, 2).mean(axis=1), 1)
        for k in range(len(tv)):
            d = (t0 + dt.timedelta(seconds=tv[k] * unit)).date()
            if np.isfinite(prof[k]).any():
                times.append(d)
                rows.append(prof[k])
    if not times:
        raise RuntimeError('no GODAS pentads')
    cut = times[-1] - dt.timedelta(days=days)
    keep = [i for i, d in enumerate(times) if d >= cut]
    log(f'GODAS Kelvin waves: {len(keep)} pentads to {times[-1]}')
    return {
        'name': 'Equatorial Pacific 0-300 m temperature anomaly, 2S-2N',
        'source': 'NOAA CPC GODAS pentad equatorial section (anomaly vs 1991-2020)',
        'unit': '°C',
        'axis': 'lon',
        'times': [times[i].isoformat() for i in keep],
        'ys': [float(v) for v in lons],
        'values': [[None if not np.isfinite(v) else round(float(v), 2) for v in rows[i]] for i in keep],
    }


def singapore_qbo(years: int = 10) -> dict:
    """Monthly zonal wind (m/s) at the QBO stations, last `years` years."""
    rows = []
    for line in http_get(QBO_URL).text.splitlines():
        m = re.match(r'^(\d{5})\s+(\d{4})\s+(.*)$', line)
        if not m:
            continue
        tok = m.group(3).split()
        nums = [t for t in tok if re.fullmatch(r'-?\d+', t)]
        if len(nums) >= 14 and len(tok) >= 14:  # value / flag pairs
            vals = nums[0:14:2]
        elif len(nums) >= 7:
            vals = nums[:7]
        else:
            continue
        yy, mm = int(m.group(2)[:2]), int(m.group(2)[2:])
        if not 1 <= mm <= 12:
            continue
        y = 1900 + yy if yy >= 50 else 2000 + yy
        rows.append((ym(y, mm), [int(v) / 10 for v in vals]))
    rows.sort()
    cut = ym(utcnow().year - years, utcnow().month)
    rows = [r for r in rows if r[0] >= cut]
    log(f'Singapore QBO: {rows[0][0]}..{rows[-1][0]}')
    return {
        'name': 'Monthly zonal wind at Singapore (radiosonde)',
        'source': 'FU Berlin / KIT QBO data (Singapore 48698)',
        'unit': 'm/s',
        'axis': 'hPa',
        'times': [m for m, _ in rows],
        'ys': QBO_LEVELS,
        'values': [v for _, v in rows],
    }
