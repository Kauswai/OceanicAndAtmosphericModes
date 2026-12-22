"""ENSO Longitude Index (ELI) from daily NOAA OISST v2.1.

Williams & Patricola (2018, GRL, doi:10.1029/2018GL079203): for each time step the
convective threshold is the tropical-mean SST over 5S-5N (all longitudes); ELI is the
average longitude of the Pacific points (5S-5N) whose SST is at least that threshold.
It tracks how far east the rising branch of the Walker circulation (deep convection)
has moved: ~155-160E in the mean, 160-175E for Modoki / central-Pacific El Nino,
beyond 185E (175W) for extreme (eastern-Pacific) El Nino.

The paper uses monthly SST; here it is computed daily and smoothed with a trailing
15-day mean, as on CyclonicWx's ENSO Longitude Index chart.

History (1982 on) is built once with `python eli.py --history` and stored in
eli_history.json; the pipeline only fetches the years after it.
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import struct
import sys
from pathlib import Path

import numpy as np

from common import http_get, log, utcnow

OISST = 'https://psl.noaa.gov/thredds/dodsC/Datasets/noaa.oisst.v2.highres/sst.day.mean.{year}.nc'
# OISST 0.25 deg grid: lat[340] = -4.875, lat[379] = 4.875; take every other point (0.5 deg)
LAT_SLICE = (340, 2, 379)
LON_SLICE = (0, 2, 1439)
PAC_W, PAC_E = 120.0, 280.0  # Pacific basin, 120E-80W
SMOOTH = 15
HISTORY_FILE = Path(__file__).with_name('eli_history.json')
CLIM_YEARS = (1991, 2020)


def _dods_first_array(raw: bytes, n_expected: int) -> np.ndarray:
    """First array in a DAP2 binary (.dods) response: two big-endian uint32 lengths,
    then XDR float32 values."""
    i = raw.index(b'\nData:\n') + len(b'\nData:\n')
    n, n2 = struct.unpack('>II', raw[i:i + 8])
    if n != n2 or n != n_expected:
        raise ValueError(f'unexpected DAP length {n}/{n2}, wanted {n_expected}')
    return np.frombuffer(raw, dtype='>f4', count=n, offset=i + 8).astype(np.float64)


def _ntime(year: int) -> int:
    import re
    dds = http_get(OISST.format(year=year) + '.dds').text
    return int(re.search(r'time = (\d+)', dds).group(1))


def fetch_year(year: int) -> tuple[list[dt.date], np.ndarray, np.ndarray]:
    """Daily SST for 5S-5N (0.5 deg), all longitudes: dates, lons, sst (time, lat, lon)."""
    nt = _ntime(year)
    a, s, b = LAT_SLICE
    nlat = len(range(a, b + 1, s))
    c, s2, d = LON_SLICE
    nlon = len(range(c, d + 1, s2))
    url = OISST.format(year=year) + f'.dods?sst[0:1:{nt - 1}][{a}:{s}:{b}][{c}:{s2}:{d}]'
    log(f'ELI: OISST {year} ({nt} days)')
    raw = http_get(url, timeout=600).content
    sst = _dods_first_array(raw, nt * nlat * nlon).reshape(nt, nlat, nlon)
    sst[(np.abs(sst) > 100) | (sst < -5)] = np.nan  # land / fill
    lons = 0.125 + 0.25 * np.arange(c, d + 1, s2)
    dates = [dt.date(year, 1, 1) + dt.timedelta(days=k) for k in range(nt)]
    return dates, lons, sst


def daily_eli(lons: np.ndarray, sst: np.ndarray) -> np.ndarray:
    """ELI for each day (unsmoothed), degrees east (120-280)."""
    thr = np.nanmean(sst, axis=(1, 2))  # tropical mean 5S-5N, cos(lat) ~ 1 here
    pac = (lons >= PAC_W) & (lons <= PAC_E)
    warm = sst[:, :, pac] >= thr[:, None, None]
    lon2 = np.broadcast_to(lons[pac], warm.shape[1:])
    out = np.full(len(thr), np.nan)
    for k in range(len(thr)):
        w = warm[k]
        if w.any():
            out[k] = float(lon2[w].mean())
    return out


def trailing_mean(x: np.ndarray, n: int = SMOOTH) -> np.ndarray:
    out = np.full(len(x), np.nan)
    for i in range(len(x)):
        seg = x[max(0, i - n + 1): i + 1]
        if np.isfinite(seg).sum() >= n // 2 + 1:
            out[i] = np.nanmean(seg)
    return out


def years_series(years: list[int]) -> dict[int, list[float | None]]:
    """Smoothed daily ELI for consecutive years; the 15-day window runs across Jan 1."""
    raw: list[float] = []
    spans: list[tuple[int, int, int]] = []
    for y in years:
        _, lons, sst = fetch_year(y)
        e = daily_eli(lons, sst)
        spans.append((y, len(raw), len(e)))
        raw.extend(e.tolist())
    sm = trailing_mean(np.array(raw))
    return {y: [None if not np.isfinite(v) else round(float(v), 1) for v in sm[i0:i0 + n]] for y, i0, n in spans}


def climatology(series: dict[int, list]) -> list[float | None]:
    """Mean smoothed ELI by day of year (1-366) over CLIM_YEARS."""
    rows = []
    for y in range(CLIM_YEARS[0], CLIM_YEARS[1] + 1):
        v = series.get(y)
        if not v:
            continue
        a = np.array([np.nan if x is None else x for x in v], float)
        if len(a) == 365:  # put day 365 at 366 so doy lines up after Feb 28 approximately
            a = np.concatenate([a[:59], [np.nan], a[59:]])
        rows.append(a)
    m = np.nanmean(np.array(rows), axis=0)
    return [None if not np.isfinite(v) else round(float(v), 1) for v in m]


def build_history(start: int, end: int) -> dict:
    yrs = list(range(start, end + 1))
    ser = years_series(yrs)
    return {
        'source': 'NOAA OISST v2.1 daily (PSL OPeNDAP), 0.5 deg subset',
        'method': 'Williams & Patricola (2018); trailing 15-day mean',
        'climYears': list(CLIM_YEARS),
        'years': {str(y): v for y, v in ser.items()},
        'clim': climatology(ser),
    }


def build() -> dict:
    """ELI block for modes.json: stored history plus the years after it, recomputed."""
    hist = json.loads(HISTORY_FILE.read_text(encoding='utf-8'))
    last = max(int(y) for y in hist['years'])
    now = utcnow().date()
    # recompute from the last stored year so the running mean crosses Jan 1 correctly
    new = years_series(list(range(last, now.year + 1)))
    years = dict(hist['years'])
    for y, v in new.items():
        if y > last:
            years[str(y)] = v
    cur = years[str(now.year)] if str(now.year) in years else years[str(max(int(k) for k in years))]
    n = max(i for i, v in enumerate(cur) if v is not None) if any(v is not None for v in cur) else -1
    latest_year = int(max(int(k) for k in years))
    latest_date = dt.date(latest_year, 1, 1) + dt.timedelta(days=n)
    log(f'ELI: latest {latest_date} {cur[n] if n >= 0 else None}')
    return {
        'name': 'ENSO Longitude Index (ELI)',
        'source': hist['source'],
        'method': hist['method'],
        'climYears': hist['climYears'],
        'clim': hist['clim'],
        'years': years,
        'latest': {'date': latest_date.isoformat(), 'value': cur[n] if n >= 0 else None},
    }


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    ap = argparse.ArgumentParser()
    ap.add_argument('--history', action='store_true', help='rebuild eli_history.json')
    ap.add_argument('--start', type=int, default=1982)
    ap.add_argument('--end', type=int, default=utcnow().year - 1)
    a = ap.parse_args()
    if a.history:
        h = build_history(a.start, a.end)
        HISTORY_FILE.write_text(json.dumps(h, separators=(',', ':')), encoding='utf-8')
        log(f'wrote {HISTORY_FILE} ({HISTORY_FILE.stat().st_size // 1024} kB)')
    else:
        b = build()
        print(json.dumps({k: v for k, v in b.items() if k not in ('years', 'clim')}, indent=1))
