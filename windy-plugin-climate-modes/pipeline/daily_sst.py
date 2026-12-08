"""
Daily SST indices from two 0.25-degree analyses, both read from AWS open data:

  OISST  NOAA OISST v2.1 (AVHRR), final + preliminary daily files   ~1-2 days behind
  CDAS   SST analysis used by NCEP's CDAS / CFS (cdas1.tHHz.sstgrb)  same day

Both are turned into anomalies against the OISST 1991-2020 daily climatology of each box
(daily_clim.npz, built once by calibrate_daily.py from NOAA PSL's long-term mean). CDAS
SST runs cooler than OISST, so its anomalies are lower: it is shown as its own source.

Each box uses the same 0.25-degree points (sub-sampled, ocean only) as its climatology.
"""
from __future__ import annotations

import datetime as dt
import json
import os
import threading
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

from common import http_get, log, rnd, session, utcnow
from sst_indices import REGIONS, derived

CLIM_PATH = Path(__file__).with_name('daily_clim.npz')
OISST = 'https://noaa-cdr-sea-surface-temp-optimum-interpolation-pds.s3.amazonaws.com/data/v2.1/avhrr'
CDAS_AWS = 'https://noaa-cfs-pds.s3.amazonaws.com'
CDAS_NOMADS = 'https://nomads.ncep.noaa.gov/pub/data/nccf/com/cfs/prod'

# boxes computed daily, with the sub-sampling step on the 0.25-degree grid
DAILY_BOXES: dict[str, int] = {
    'nino12': 2, 'nino3': 4, 'nino34': 2, 'nino4': 4, 'trop': 8,
    'iod_w': 2, 'iod_e': 2, 'iobm': 4, 'atl3': 2, 'tna': 4, 'tsa': 4,
    'aba': 1, 'dni': 1, 'nni': 1, 'siod_w': 2, 'siod_e': 2, 'sasd_sw': 2, 'sasd_ne': 2,
    'cni': 1, 'chile': 1, 'spmm': 2,
}
# derived indices that only need daily boxes (TPI is monthly only)
DAILY_DERIVED = ['rnino34', 'dmi', 'amm', 'siod', 'sasd']
DAILY_OUT = ['nino12', 'nino3', 'nino34', 'nino4', 'iod_w', 'iod_e', 'iobm', 'atl3', 'tna', 'tsa', 'aba',
             'dni', 'nni', 'cni', 'chile', 'spmm'] + DAILY_DERIVED

LAT025 = -89.875 + 0.25 * np.arange(720)
LON025 = 0.125 + 0.25 * np.arange(1440)


def box_index(name: str) -> tuple[np.ndarray, np.ndarray]:
    """Row / column indices of a box on the 0.25-degree grid (lat ascending, lon 0..360)."""
    s, n, w, e = REGIONS[name]
    step = DAILY_BOXES[name]
    rows = np.where((LAT025 >= s) & (LAT025 <= n))[0][::step]
    if e - w >= 360:
        cols = np.arange(0, 1440)
    else:
        span = (e - w) % 360
        cols = np.where(((LON025 - w) % 360) <= span)[0]
    return rows, cols[::step]


def box_weights(name: str) -> np.ndarray:
    rows, cols = box_index(name)
    return np.cos(np.deg2rad(LAT025[rows]))[:, None] * np.ones((1, len(cols)))


class Climatology:
    def __init__(self):
        z = np.load(CLIM_PATH)
        self.means = {k: z[f'{k}_mean'] for k in DAILY_BOXES}  # (365,) degC
        self.masks = {k: z[f'{k}_mask'] for k in DAILY_BOXES}  # ocean points of the box

    @staticmethod
    def doy(d: dt.date) -> int:
        """0..364, Feb 29 shares Feb 28."""
        n = d.timetuple().tm_yday
        if d.year % 4 == 0 and (d.year % 100 != 0 or d.year % 400 == 0) and n >= 60:
            n -= 1
        return n - 1

    def anomalies(self, field: np.ndarray, day: dt.date) -> dict[str, float]:
        """field: (720, 1440) SST in degC, lat ascending. Returns box-mean anomalies."""
        out = {}
        k = self.doy(day)
        for name in DAILY_BOXES:
            rows, cols = box_index(name)
            sub = field[np.ix_(rows, cols)]
            m = self.masks[name] & np.isfinite(sub)
            w = box_weights(name)
            if m.sum() < 0.5 * self.masks[name].sum():
                out[name] = float('nan')  # mostly missing (bad file)
                continue
            # climatology mean over the same points: stored per point would be large, so the
            # box mean of the climatology is used; points missing today are rare (masked land)
            out[name] = float((sub[m] * w[m]).sum() / w[m].sum() - self.means[name][k])
        return out


# --------------------------------------------------------------------------------------
# readers
# --------------------------------------------------------------------------------------

_decode_lock = threading.Lock()  # ecCodes and HDF5 decoding are not thread-safe


def oisst_url(day: dt.date, prelim: bool) -> str:
    tail = '_preliminary' if prelim else ''
    return f'{OISST}/{day:%Y%m}/oisst-avhrr-v02r01.{day:%Y%m%d}{tail}.nc'


def read_oisst(day: dt.date) -> tuple[np.ndarray, bool] | None:
    """SST field (degC) and whether it is preliminary; None if not published yet."""
    import netCDF4

    for prelim in (False, True):
        try:
            buf = http_get(oisst_url(day, prelim), timeout=120, tries=3).content
        except Exception:
            continue
        with _decode_lock:  # HDF5 is not thread-safe
            with netCDF4.Dataset('oisst.nc', memory=buf) as ds:
                sst = np.asarray(ds['sst'][0, 0].filled(np.nan), dtype=np.float64)
        return sst, prelim
    return None




def read_cdas(day: dt.date) -> np.ndarray | None:
    """CDAS SST analysis (degC) for a day: 00Z file from AWS, or NOMADS for recent days."""
    import eccodes

    for base in (CDAS_AWS, CDAS_NOMADS):
        url = f'{base}/cdas.{day:%Y%m%d}/cdas1.t00z.sstgrb'
        try:
            buf = http_get(url, timeout=120, tries=2).content
        except Exception:
            continue
        with _decode_lock:
            gid = eccodes.codes_new_from_message(buf)
            try:
                vals = eccodes.codes_get_values(gid).reshape(720, 1440)
                if not eccodes.codes_get(gid, 'jScansPositively'):
                    vals = vals[::-1]
            finally:
                eccodes.codes_release(gid)
        return vals - 273.15
    return None


class DailyCache:
    """Box anomalies per source and day, kept between runs (actions/cache)."""

    def __init__(self, path: Path | None):
        self.path = path
        self.data: dict = {'oisst': {}, 'cdas': {}}
        if path and path.exists():
            try:
                self.data = json.loads(path.read_text())
            except Exception:
                pass

    def save(self):
        if self.path:
            self.path.parent.mkdir(parents=True, exist_ok=True)
            tmp = self.path.with_suffix('.tmp')
            tmp.write_text(json.dumps(self.data))
            os.replace(tmp, self.path)


def build(cache: Path | None, days: int = 180, workers: int = 16) -> dict:
    clim = Climatology()
    store = DailyCache(cache / 'daily_sst.json' if cache else None)
    today = utcnow().date()
    wanted = [today - dt.timedelta(days=k) for k in range(days, -1, -1)]

    def oisst_job(day: dt.date):
        key = day.isoformat()
        old = store.data['oisst'].get(key)
        # final files never change; preliminary ones are replaced within ~2 weeks
        if old and not old.get('prelim'):
            return
        if old and old.get('prelim') and (today - day).days < 3:
            return  # a final file cannot exist yet
        res = read_oisst(day)
        if res is None:
            return
        field, prelim = res
        if old and old.get('prelim') and prelim:
            return
        store.data['oisst'][key] = {'prelim': prelim, **clim.anomalies(field, day)}

    def cdas_job(day: dt.date):
        key = day.isoformat()
        if key in store.data['cdas'] and (today - day).days > 1:
            return
        field = read_cdas(day)
        if field is not None:
            store.data['cdas'][key] = clim.anomalies(field, day)

    def guarded(job):
        def run(day):
            try:
                job(day)
            except Exception as e:  # one bad file must not stop the rest
                log(f'daily {job.__name__} {day}: {e.__class__.__name__}: {e}')
        return run

    with ThreadPoolExecutor(workers) as pool:
        list(pool.map(guarded(oisst_job), wanted))
        list(pool.map(guarded(cdas_job), wanted))
    # drop days that left the window
    first = wanted[0].isoformat()
    for src in store.data.values():
        for k in [k for k in src if k < first]:
            del src[k]
    store.save()

    out = {}
    for src, label in (('oisst', 'NOAA OISST v2.1 (AWS), anomalies vs OISST 1991-2020'),
                       ('cdas', 'NCEP CDAS SST analysis (00Z), anomalies vs OISST 1991-2020')):
        dates = sorted(store.data[src])
        if not dates:
            continue
        boxes = {k: np.array([store.data[src][d].get(k, np.nan) for d in dates], dtype=float) for k in DAILY_BOXES}
        boxes.update({k: v for k, v in derived({**boxes, 'tpi_1': 0, 'tpi_2': 0, 'tpi_3': 0},
                                               json.loads(Path(__file__).with_name('patterns.json')
                                                          .read_text()).get('rel_scale', 1.0)).items()
                      if k in DAILY_DERIVED})
        prelim_from = next((d for d in dates if store.data[src][d].get('prelim')), None)
        out[src] = {
            'source': label,
            'dates': dates,
            'preliminaryFrom': prelim_from,
            'series': {k: [rnd(x) for x in boxes[k]] for k in DAILY_OUT},
        }
        log(f'daily {src}: {dates[0]}..{dates[-1]} ({len(dates)} days)')
    return out
