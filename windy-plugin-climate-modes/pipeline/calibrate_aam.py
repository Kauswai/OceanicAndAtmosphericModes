#!/usr/bin/env python3
"""
One-off calibration of the GEFS circulation diagnostics (writes aam_calibration.json).

AAM
  * Climatology: NASA MERRA-2 relative AAM (motion term H3, full column), daily means
    1991-2020, fitted with a mean + 4 harmonics; sigma = std of the daily anomalies.
  * Offset: GEFS control 00Z analysis (12 levels, 1000-10 hPa) minus MERRA-2 00Z, every
    3rd day from 1 Jan 2025 to the end of MERRA-2. A single offset predicted a held-out
    year better than offset + slope or seasonal terms.

Equatorial 850 hPa wind (westerly wind bursts)
  * NCEP/NCAR R1 1991-2020 monthly long-term mean, 5S-5N, 2.5 degree longitudes over
    120E-80W, fitted with a mean + 2 harmonics per longitude.

Usage:  python pipeline/calibrate_aam.py [--cache .cache] [--r1-ltm uwnd.mon.ltm.1991-2020.nc]
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

from aam import (CALIBRATION_PATH, LATS, LEVELS, NASA_AAM, UNIT, WWB_LONS, aam_from_zonal_mean,
                 fit_harmonics, gefs_url, harmonic, nasa_aam_daily, read_fields)
from common import download, log

R1_LTM = 'https://downloads.psl.noaa.gov/Datasets/ncep.reanalysis.derived/pressure/uwnd.mon.ltm.1991-2020.nc'
START = dt.date(2025, 1, 1)


def m2_00z(text: str) -> dict[dt.date, float]:
    out = {}
    for line in text.splitlines():
        if line.startswith('#') or line[11:13] != '00':
            continue
        t = line.split()
        out[dt.date(int(t[0][:4]), int(t[0][5:7]), int(t[0][8:10]))] = float(t[11].replace('D', 'E'))
    return out


def gefs_aam(day: dt.date, cache: Path) -> float | None:
    cf = cache / f'{day:%Y%m%d}.json'
    if cf.exists():
        return json.loads(cf.read_text())
    try:
        f = read_fields(gefs_url(dt.datetime(day.year, day.month, day.day), 'gec00', 0), [f'UGRD:{lv} mb' for lv in LEVELS])
    except Exception as e:
        log(f'GEFS {day}: {e}')
        return None
    v = aam_from_zonal_mean(np.array([f[f'UGRD:{lv} mb'].mean(axis=1) for lv in LEVELS]), LATS)
    cf.write_text(json.dumps(v))
    return v


def wwb_climatology(path: Path) -> list[list[float]]:
    import netCDF4

    with netCDF4.Dataset(path) as ds:
        lev = list(np.asarray(ds['level'][:]).astype(int)).index(850)
        lat = np.asarray(ds['lat'][:])
        lon = np.asarray(ds['lon'][:])
        u = np.asarray(ds['uwnd'][:, lev], dtype=float)  # (12, lat, lon)
    sel = np.abs(lat) <= 5
    w = np.cos(np.deg2rad(lat[sel]))
    eq = (u[:, sel, :] * w[None, :, None]).sum(axis=1) / w.sum()  # (12, lon)
    doy = (np.arange(12) + 0.5) * 365.25 / 12 + 1
    out = []
    for x in WWB_LONS:
        j = int(np.argmin(np.abs(lon - x)))
        out.append([round(c, 3) for c in fit_harmonics(doy, eq[:, j], 2)])
    return out


def main():
    p = argparse.ArgumentParser()
    p.add_argument('--cache', type=Path, default=Path('.cache'))
    p.add_argument('--r1-ltm', type=Path, help='local copy of uwnd.mon.ltm.1991-2020.nc')
    args = p.parse_args()
    cal = json.loads(CALIBRATION_PATH.read_text()) if CALIBRATION_PATH.exists() else {}

    # --- MERRA-2 climatology and sigma
    text = download(f'{NASA_AAM}/aam_merra2.txt', args.cache / 'nasa_aam_merra2.txt', 12).read_text()
    daily = nasa_aam_daily(text)
    base = [(d, v) for d, v in daily.items() if 1991 <= d.year <= 2020]
    doy = np.array([d.timetuple().tm_yday for d, _ in base])
    y = np.array([v for _, v in base])
    clim = fit_harmonics(doy, y, 4)
    resid = y - np.array([harmonic(clim, d) for d, _ in base])
    sigma = float(resid.std())
    log(f'MERRA-2 1991-2020: mean {clim[0] / UNIT:.2f}e25, sigma {sigma / UNIT:.3f}e25')

    # --- GEFS offset against MERRA-2 (00Z)
    m2 = m2_00z(text)
    days = [START + dt.timedelta(days=k) for k in range(0, (max(m2) - START).days + 1, 3)]
    gcache = args.cache / 'aamcal'
    gcache.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(16) as pool:
        g = list(pool.map(lambda d: gefs_aam(d, gcache), days))
    pairs = np.array([(gv, m2[d]) for d, gv in zip(days, g) if gv is not None and d in m2])
    diff = pairs[:, 0] - pairs[:, 1]
    r = float(np.corrcoef(pairs.T)[0, 1])
    offset = float(diff.mean())
    log(f'GEFS - MERRA-2: n {len(pairs)}, mean {offset / UNIT:.3f}e25, std {diff.std() / UNIT:.3f}e25, r = {r:.4f}')

    # --- equatorial 850 hPa wind climatology
    ltm = args.r1_ltm or download(R1_LTM, args.cache / 'uwnd.mon.ltm.1991-2020.nc')
    wwb = wwb_climatology(ltm)

    cal = {
        'offset': offset,
        'period': f'{days[0]}..{max(m2)}',
        'r': round(r, 4),
        'n': int(len(pairs)),
        'diffStd': float(diff.std()),
        'note': 'GEFS control 00Z analysis (12 levels) minus NASA MERRA-2 relative AAM (H3) at 00Z',
        'aam_clim': clim,
        'sigma': sigma,
        'clim_note': 'NASA MERRA-2 relative AAM, daily means 1991-2020, mean + 4 harmonics',
        'u850eq_lons': [float(x) for x in WWB_LONS],
        'u850eq_clim': wwb,
        'u850eq_note': 'NCEP/NCAR R1 1991-2020 monthly LTM, 850 hPa, 5S-5N, mean + 2 harmonics',
    }
    CALIBRATION_PATH.write_text(json.dumps(cal, indent=1))
    log(f'wrote {CALIBRATION_PATH}')


if __name__ == '__main__':
    main()
