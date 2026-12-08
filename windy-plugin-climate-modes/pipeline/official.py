"""
Official / published index series, shown next to (or instead of) the computed ones.

  NOAA CPC   ONI and RONI (ERSSTv6, official ENSO index since Feb 2026), weekly and
             monthly OISST Nino indices (absolute and relative), SOI, equatorial SOI,
             QBO 50 / 30 hPa zonal wind
  NOAA NCEI  ERSST PDO
  NOAA PSL   IPO tripole index (TPI)
  D. Vimont  PMM and AMM SST indices (published with a delay of several months)
  E. Di Lorenzo  NPGO

Every fetch is independent: a source that is down is just left out.
"""
from __future__ import annotations

import datetime as dt
import re

from common import http_get, log, rnd

CPC = 'https://www.cpc.ncep.noaa.gov/data/indices'
SEASONS = ['DJF', 'JFM', 'FMA', 'MAM', 'AMJ', 'MJJ', 'JJA', 'JAS', 'ASO', 'SON', 'OND', 'NDJ']
NUM = re.compile(r'-?\d+\.\d+')


def ym(y: int, m: int) -> str:
    return f'{y:04d}-{m:02d}'


def year_table(text: str, block: int = 0, missing: float = -99.0) -> dict[str, float]:
    """CPC style 'YEAR JAN ... DEC' tables (values may run together); `block` picks the
    n-th table in files with several (original / anomaly / standardized)."""
    out: dict[str, float] = {}
    n = -1
    for line in text.splitlines():
        if line.strip().upper().startswith('YEAR'):
            n += 1
            continue
        if n != block:
            continue
        m = re.match(r'^\s*(\d{4})(.*)$', line)
        if not m:
            continue
        vals = [float(v) for v in NUM.findall(m.group(2))]
        for k, v in enumerate(vals[:12]):
            if v > missing and abs(v) < 90:
                out[ym(int(m.group(1)), k + 1)] = v
    return out


def seasonal(text: str, col: int) -> dict[str, float]:
    """'SEAS YR ... ANOM' files -> value at the centre month of each season."""
    out = {}
    for line in text.splitlines():
        p = line.split()
        if len(p) > col and p[0] in SEASONS:
            try:
                out[ym(int(p[1]), SEASONS.index(p[0]) + 1)] = float(p[col])
            except ValueError:
                pass
    return out


def weekly(text: str, relative: bool) -> dict:
    """CPC weekly Nino SST: absolute file has SST+SSTA pairs, relative file SSTA only."""
    dates, series = [], {k: [] for k in ('nino12', 'nino3', 'nino34', 'nino4')}
    for line in text.splitlines():
        m = re.match(r'^\s*(\d{2}[A-Z]{3}\d{4})\s+(.*)$', line)
        if not m:
            continue
        nums = [float(v) for v in NUM.findall(m.group(2))]
        anoms = nums if relative else nums[1::2]
        if len(anoms) < 4:
            continue
        dates.append(dt.datetime.strptime(m.group(1), '%d%b%Y').date().isoformat())
        for k, v in zip(series, anoms[:4]):
            series[k].append(v)
    return {'dates': dates, 'series': series}


def monthly_rows(text: str, cols: dict[str, int]) -> dict[str, dict[str, float]]:
    """'YEAR MON v1 v2 ...' tables."""
    out = {k: {} for k in cols}
    for line in text.splitlines():
        p = line.split()
        if len(p) < 3 or not p[0].isdigit():
            continue
        try:
            key = ym(int(p[0]), int(p[1]))
            for k, c in cols.items():
                out[k][key] = float(p[c])
        except (ValueError, IndexError):
            continue
    return out


def fetch(name: str, fn):
    try:
        return fn()
    except Exception as e:
        log(f'official {name}: not available ({e.__class__.__name__}: {e})')
        return None


def collect() -> dict:
    """Everything as {key: {name, source, freq, values: {YYYY-MM or date: v}}} plus weekly."""
    out: dict = {'monthly': {}, 'weekly': {}}

    def add(key, name, source, values):
        if values:
            out['monthly'][key] = {'name': name, 'source': source, 'values': values}

    oni = fetch('ONI', lambda: seasonal(http_get(f'{CPC}/oni.ascii.txt').text, 3))
    add('oni', 'ONI (CPC, ERSSTv6, 3-month mean)', 'NOAA CPC', oni)
    roni = fetch('RONI', lambda: seasonal(http_get(f'{CPC}/RONI.ascii.txt').text, 2))
    add('roni', 'RONI (CPC official ENSO index)', 'NOAA CPC', roni)

    rel = fetch('rel monthly', lambda: monthly_rows(http_get(f'{CPC}/rel_mthsst9120.txt').text,
                                                    {'nino12': 2, 'nino3': 3, 'nino4': 4, 'nino34': 5}))
    if rel:
        for k, v in rel.items():
            add(f'cpc_rel_{k}', f'CPC relative {k} (OISST, monthly)', 'NOAA CPC', v)
    abs_m = fetch('sstoi', lambda: monthly_rows(http_get(f'{CPC}/sstoi.indices').text,
                                                {'nino12': 3, 'nino3': 5, 'nino4': 7, 'nino34': 9}))
    if abs_m:
        for k, v in abs_m.items():
            add(f'cpc_oi_{k}', f'CPC {k} (OISST, monthly)', 'NOAA CPC', v)

    for key, fname, rel_ in (('abs', 'wksst9120.for', False), ('rel', 'rel_wksst9120.txt', True)):
        w = fetch(f'weekly {key}', lambda f=fname, r=rel_: weekly(http_get(f'{CPC}/{f}').text, r))
        if w and w['dates']:
            n = 104  # two years of weeks
            out['weekly'][key] = {
                'source': 'NOAA CPC weekly OISST' + (' (relative)' if rel_ else ''),
                'dates': w['dates'][-n:],
                'series': {k: [rnd(x) for x in v[-n:]] for k, v in w['series'].items()},
            }

    soi = fetch('SOI', lambda: year_table(http_get(f'{CPC}/soi').text, block=1, missing=-99))
    add('soi', 'SOI (CPC, standardized Tahiti - Darwin)', 'NOAA CPC', soi)
    eqsoi = fetch('EQSOI', lambda: year_table('YEAR\n' + http_get(f'{CPC}/reqsoi.for').text.replace(' 999.9', ' -999.9'),
                                             block=0, missing=-99))
    add('eqsoi', 'Equatorial SOI (CPC)', 'NOAA CPC', eqsoi)
    for lev in ('50', '30'):
        q = fetch(f'QBO {lev}', lambda l=lev: year_table(http_get(f'{CPC}/qbo.u{l}.index').text, block=0, missing=-999))
        add(f'qbo{lev}', f'QBO {lev} hPa zonal wind (CPC)', 'NOAA CPC', q)

    pdo = fetch('PDO', lambda: year_table(
        http_get('https://www.ncei.noaa.gov/pub/data/cmb/ersst/v5/index/ersst.v5.pdo.dat').text, block=0, missing=-99))
    add('pdo', 'NCEI ERSST PDO', 'NOAA NCEI', pdo)
    tpi = fetch('TPI', lambda: year_table(
        'YEAR\n' + http_get('https://psl.noaa.gov/data/timeseries/IPOTPI/tpi.timeseries.ersstv5.data').text, block=0, missing=-99))
    add('tpi', 'IPO tripole index (NOAA PSL, ERSSTv5)', 'NOAA PSL', tpi)

    for key, f in (('pmm', 'PMM.txt'), ('amm', 'AMM.txt')):
        rows = fetch(key, lambda f=f: monthly_rows(
            http_get(f'https://www.aos.wisc.edu/dvimont/MModes/RealTime/{f}').text, {'sst': 2}))
        if rows:
            add(key, f'{key.upper()} SST index (Chiang & Vimont)', 'D. Vimont, U. Wisconsin', rows['sst'])

    def npgo():
        vals = {}
        for line in http_get('https://www.o3d.org/npgo/data/NPGO.txt').text.splitlines():
            p = line.split()
            if len(p) >= 3 and not line.lstrip().startswith('#'):
                try:
                    vals[ym(int(float(p[0])), int(float(p[1])))] = float(p[2])
                except ValueError:
                    pass
        return vals

    add('npgo', 'NPGO (Di Lorenzo et al. 2008)', 'o3d.org', fetch('NPGO', npgo))
    log(f'official: {", ".join(out["monthly"])}; weekly: {", ".join(out["weekly"])}')
    return out
