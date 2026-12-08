#!/usr/bin/env python3
"""
One-off: OISST 1991-2020 daily climatology of every daily box (writes daily_clim.npz).

Reads NOAA PSL's long-term mean (sst.day.mean.ltm.1991-2020.nc, 1.4 GB: download it once
from https://downloads.psl.noaa.gov/Datasets/noaa.oisst.v2.highres/) on the same sub-sampled
0.25-degree points daily_sst.py uses, and stores per box the 365-day area-weighted mean and
the ocean mask. Without --ltm it reads the file through OPeNDAP instead (slow).

Usage:  python pipeline/calibrate_daily.py [--ltm path/to/sst.day.mean.ltm.1991-2020.nc]
"""
from __future__ import annotations

import argparse

import numpy as np

from common import log, opendap_ascii
from daily_sst import CLIM_PATH, DAILY_BOXES, box_index, box_weights

LTM = 'https://psl.noaa.gov/thredds/dodsC/Datasets/noaa.oisst.v2.highres/sst.day.mean.ltm.1991-2020.nc'


def runs(idx: np.ndarray) -> list[tuple[int, int, int]]:
    """Split an index array into (start, step, stop) runs for OPeNDAP."""
    if len(idx) == 1:
        return [(int(idx[0]), 1, int(idx[0]))]
    step = int(idx[1] - idx[0])
    out, start = [], 0
    for i in range(1, len(idx)):
        if idx[i] - idx[i - 1] != step:
            out.append((int(idx[start]), step, int(idx[i - 1])))
            start = i
    out.append((int(idx[start]), step, int(idx[-1])))
    return out


def local_box(path: str, name: str) -> np.ndarray:
    import netCDF4

    rows, cols = box_index(name)
    with netCDF4.Dataset(path) as ds:
        lat = ds['lat'][:]
        assert lat[0] < lat[-1], 'expected latitude ascending'
        v = ds['sst'][:, rows, cols]  # netCDF4 indexes each dimension separately
        return np.asarray(v.filled(np.nan) if hasattr(v, 'filled') else v, dtype=np.float64)


def main():
    p = argparse.ArgumentParser()
    p.add_argument('--ltm', help='local copy of sst.day.mean.ltm.1991-2020.nc')
    args = p.parse_args()
    arrays = {}
    for name in DAILY_BOXES:
        if args.ltm:
            ltm = local_box(args.ltm, name)
            mask = np.isfinite(ltm).all(axis=0)
            w = box_weights(name)
            mean = np.array([(ltm[k][mask] * w[mask]).sum() / w[mask].sum() for k in range(365)])
            arrays[f'{name}_mean'] = mean
            arrays[f'{name}_mask'] = mask
            log(f'{name}: {mask.sum()} ocean points, annual mean {mean.mean():.2f} C')
            continue
        rows, cols = box_index(name)
        (r0, rs, r1), = runs(rows)
        parts = []
        for c0, cs, c1 in runs(cols):
            chunks = []
            for d0 in range(0, 365, 92):  # keep each OPeNDAP response modest
                d1 = min(d0 + 91, 364)
                chunks.append(opendap_ascii(LTM, f'sst[{d0}:1:{d1}][{r0}:{rs}:{r1}][{c0}:{cs}:{c1}]'))
            parts.append(np.concatenate(chunks, axis=0))
        ltm = np.concatenate(parts, axis=2)  # (365, rows, cols)
        mask = np.isfinite(ltm).all(axis=0)
        w = box_weights(name)
        mean = np.array([(ltm[k][mask] * w[mask]).sum() / w[mask].sum() for k in range(365)])
        arrays[f'{name}_mean'] = mean.astype(np.float64)
        arrays[f'{name}_mask'] = mask
        log(f'{name}: {mask.sum()} ocean points, annual mean {mean.mean():.2f} C')
    np.savez_compressed(CLIM_PATH, **arrays)
    log(f'wrote {CLIM_PATH}')


if __name__ == '__main__':
    main()
