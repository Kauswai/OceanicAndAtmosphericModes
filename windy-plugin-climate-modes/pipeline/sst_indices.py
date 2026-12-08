"""
SST-based climate indices, computed the same way from observed (ERSSTv6) and forecast
(NMME / CFSv2) monthly SST anomalies on the ERSST 2-degree grid. The daily OISST / CDAS
indices (daily_sst.py) use the same REGIONS on the 0.25-degree grid.

Grid: lat 88 .. -88 (89 rows), lon 0 .. 358 (180 columns). Land points are NaN.

  nino12/3/34/4  Nino regions                       ENSO
  rnino34    (Nino 3.4 - 20S-20N mean) x scale      relative Nino 3.4 (CPC RONI basis)
  dmi        10S-10N 50-70E minus 10S-0 90-110E     Indian Ocean Dipole (Saji et al. 1999)
  iobm       20S-20N 40-110E                         Indian Ocean basin mode
  atl3       3S-3N 20W-0                             Atlantic Nino
  amm        TNA (5.5-23.5N 57.5-15W) minus TSA (0-20S 30W-10E)   Atlantic meridional mode (SST proxy)
  aba        10-20S 8E-coast                         Benguela Nino (Angola-Benguela area)
  dni        10-20N 20W-coast                        Dakar Nino (Oettli et al. 2016)
  nni        22-32S 108E-coast                       Ningaloo Nino (Kataoka et al. 2014)
  siod       37-27S 55-65E minus 28-18S 90-100E      Subtropical Indian Ocean Dipole (Behera & Yamagata 2001)
  sasd       30-40S 30-10W minus 15-25S 20W-0        South Atlantic Subtropical Dipole (Morioka et al. 2011)
  cni        20-30N 120-110W                         California Nino (Yuan & Yamagata 2014)
  chile      18-30S 75W-coast                        Chile coastal Nino
  spmm       10-30S 90-75W                           South Pacific meridional mode region (SST proxy)
  tpi        10S-10N 170E-90W minus mean of 25-45N 140E-145W and 50-15S 150E-160W   IPO (Henley et al. 2015)
  amo        0-60N 80W-0 minus 60S-60N mean          AMO, Trenberth & Shea (2006)
  pdo        projection on a pattern regressed onto the NCEI ERSST PDO (calibrate.py)
  pmm        21S-32N 175E-95W minus the 60S-60N mean, cold-tongue (CTI) signal removed,
             projected on a pattern regressed onto the Chiang & Vimont PMM SST index
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np

LATS = np.arange(88.0, -88.1, -2.0)
LONS = np.arange(0.0, 360.0, 2.0)
LAT2D, LON2D = np.meshgrid(LATS, LONS, indexing='ij')
WEIGHTS = np.cos(np.deg2rad(LAT2D))

PATTERNS_PATH = Path(__file__).with_name('patterns.json')

# (south, north, west, east), longitudes in degrees east; west > east wraps through 0
REGIONS: dict[str, tuple[float, float, float, float]] = {
    'nino34': (-5, 5, 190, 240),
    'nino3': (-5, 5, 210, 270),
    'nino4': (-5, 5, 160, 210),
    'nino12': (-10, 0, 270, 280),
    'trop': (-20, 20, 0, 360),
    'iod_w': (-10, 10, 50, 70),
    'iod_e': (-10, 0, 90, 110),
    'iobm': (-20, 20, 40, 110),
    'atl3': (-3, 3, 340, 360),
    'tna': (5.5, 23.5, 302.5, 345),
    'tsa': (-20, 0, 330, 10),
    'aba': (-20, -10, 8, 16),
    'dni': (10, 20, 340, 346),
    'nni': (-32, -22, 108, 116),
    'siod_w': (-37, -27, 55, 65),
    'siod_e': (-28, -18, 90, 100),
    'sasd_sw': (-40, -30, 330, 350),
    'sasd_ne': (-25, -15, 340, 360),
    'cni': (20, 30, 240, 250),
    'chile': (-30, -18, 285, 290),
    'spmm': (-30, -10, 270, 285),
    'tpi_1': (25, 45, 140, 215),
    'tpi_2': (-10, 10, 170, 270),
    'tpi_3': (-50, -15, 150, 200),
    'natl': (0, 60, 280, 360),
    'glob60': (-60, 60, 0, 360),
    'cti': (-6, 6, 180, 270),
    'pdo': (20, 70, 110, 260),
    'pmm': (-21, 32, 175, 265),
}

# boxes whose own anomaly is shown (the rest only feed derived indices)
BOX_KEYS = ['nino12', 'nino3', 'nino34', 'nino4', 'iobm', 'atl3', 'aba', 'dni', 'nni', 'cni', 'chile', 'spmm',
            'iod_w', 'iod_e', 'tna', 'tsa']
DERIVED_KEYS = ['rnino34', 'dmi', 'amm', 'siod', 'sasd', 'tpi']
SST_KEYS = BOX_KEYS + DERIVED_KEYS + ['amo', 'pdo', 'pmm']


def lon_in(lon: np.ndarray, w: float, e: float) -> np.ndarray:
    if e - w >= 360:
        return np.ones_like(lon, dtype=bool)
    span = (e - w) % 360
    return ((lon - w) % 360) <= span


def box_mask(name: str, lat2d: np.ndarray = LAT2D, lon2d: np.ndarray = LON2D) -> np.ndarray:
    s, n, w, e = REGIONS[name]
    m = (lat2d >= s) & (lat2d <= n) & lon_in(lon2d, w, e)
    if name == 'pmm':
        m &= ~((lat2d >= 18) & (lon2d >= 262))  # Gulf of Mexico
    if name == 'natl':
        m &= ~((lat2d <= 8) & (lon2d <= 282))  # Pacific side of Central America
    if name == 'tna':
        m &= ~((lat2d <= 10) & (lon2d <= 285))  # Pacific side of Central America
    return m


MASKS = {k: box_mask(k) for k in REGIONS}


def box_mean(anom: np.ndarray, name: str) -> np.ndarray:
    """Area-weighted mean over a region; anom (..., 89, 180) with NaN for land."""
    m = MASKS[name]
    a = anom[..., m]
    w = np.broadcast_to(WEIGHTS[m], a.shape)
    ok = np.isfinite(a)
    return np.where(ok, a * w, 0).sum(-1) / np.maximum(np.where(ok, w, 0).sum(-1), 1e-9)


def derived(v: dict[str, np.ndarray], rel_scale: float) -> dict[str, np.ndarray]:
    """Indices built from box means (works for any shape of the box-mean arrays)."""
    return {
        'rnino34': (v['nino34'] - v['trop']) * rel_scale,
        'dmi': v['iod_w'] - v['iod_e'],
        'amm': v['tna'] - v['tsa'],
        'siod': v['siod_w'] - v['siod_e'],
        'sasd': v['sasd_sw'] - v['sasd_ne'],
        'tpi': v['tpi_2'] - 0.5 * (v['tpi_1'] + v['tpi_3']),
    }


def load_patterns() -> dict:
    """Patterns fitted by calibrate.py (PDO, PMM, CTI regression, RONI scale)."""
    raw = json.loads(PATTERNS_PATH.read_text())
    out = {'rel_scale': raw.get('rel_scale', 1.0)}
    for key in ('pdo', 'pmm'):
        p = raw[key]
        field = np.full(LAT2D.shape, np.nan)
        beta = np.full(LAT2D.shape, np.nan)
        for lat, lon, val, *rest in p['points']:
            i = int(round((88 - lat) / 2))
            j = int(round(lon / 2)) % 180
            field[i, j] = val
            if rest:
                beta[i, j] = rest[0]
        out[key] = {**p, 'field': field, 'beta': beta}
    return out


def project(anom: np.ndarray, pattern: dict) -> np.ndarray:
    """Area-weighted projection of anomaly fields onto a stored pattern, calibrated."""
    field = pattern['field']
    m = np.isfinite(field)
    a = anom[..., m]
    p = field[m]
    w = WEIGHTS[m]
    ok = np.isfinite(a)
    num = np.where(ok, a * p * w, 0).sum(-1)
    den = np.where(ok, p * p * w, 0).sum(-1)
    return pattern['a'] * num / np.maximum(den, 1e-12) + pattern['b']


def compute_indices(anom: np.ndarray, patterns: dict | None) -> dict[str, np.ndarray]:
    """All indices for anomaly fields with shape (..., 89, 180)."""
    boxes = {k: box_mean(anom, k) for k in REGIONS if k not in ('pdo', 'pmm', 'cti')}
    out = {k: boxes[k] for k in BOX_KEYS}
    out.update(derived(boxes, patterns['rel_scale'] if patterns else 1.0))
    g = boxes['glob60']
    out['amo'] = boxes['natl'] - g
    if patterns:
        out['pdo'] = project(anom, patterns['pdo'])
        # warming-trend robust: remove the 60S-60N mean first (as for the AMO)
        rel = anom - g[..., None, None]
        cti = box_mean(rel, 'cti')
        resid = rel - patterns['pmm']['beta'] * cti[..., None, None]
        out['pmm'] = project(resid, patterns['pmm'])
    return out
