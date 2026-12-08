# Work in progress: modes v2 (paused 2026-12-08)

Branch `wip/modes-v2` (local only, NOT pushed: pushing src to main rebuilds the live plugin).
`main` / GitHub Pages are untouched and still serve the working v1 plugin + data.

## Done (on this branch)
- Pipeline
  - `common.py`: HTTP retry honours 429 Retry-After.
  - `ersst.py`: ERSSTv6 (NOAA CPC's basis since 2026); dates read from the file.
  - `sst_indices.py`: new regions + indices (rnino34 = RONI basis, iobm, amm, aba Benguela,
    dni Dakar, nni Ningaloo, siod, sasd, cni California, chile, spmm, tpi IPO).
  - `calibrate.py` re-run on ERSSTv6 -> `patterns.json` (rel_scale 1.179; rel Nino3.4 vs CPC
    RONI r=0.999, Nino3.4 vs ONI 0.995, TPI 0.992, DMI 0.903, PDO 0.953, PMM 0.921).
  - `daily_sst.py` (new): daily OISST (AWS noaa-cdr-...-pds) + CDAS SST (AWS noaa-cfs-pds
    cdas.*/cdas1.t00z.sstgrb, NOMADS fallback), anomalies vs OISST 1991-2020 box climatology.
  - `calibrate_daily.py` (new): builds `pipeline/daily_clim.npz` -- NOT YET BUILT.
  - `official.py` (new, tested): CPC ONI, RONI, weekly abs/rel Nino, monthly OISST abs/rel,
    SOI, equatorial SOI, QBO 50/30; NCEI PDO; PSL TPI; Vimont PMM/AMM; NPGO.
  - `aam.py`: GEFS files also give daily QBO (u50 10S-10N) and polar vortex (u10 60N);
    static R1 climatologies stored in `aam_calibration.json` (clim_monthly, u10_60n_clim).
  - `modes_pipeline.py` rewritten -> modes.json v2 (daily/weekly/monthly/official/seasonal/tele).
- Plugin
  - `modes.ts` rewritten (v2 types, ~30 modes in groups enso/ocean/atmos, map specs,
    ensoReadings(), MJO from kauswai.github.io/MJO/mjo.json, 20 s fetch timeout).
  - `Chart.svelte`: daily lines + official overlays generalised, MJO phase in tooltip.
  - `mapLayer.ts` rewritten (map sources week/cdas/month/forecast, layer toggles, tags).

## Remaining
1. Climatology: the 1.4 GB file is downloading to the scratchpad
   (`...\scratchpad\data\oisst_ltm.nc`). If it is gone, re-download
   https://downloads.psl.noaa.gov/Datasets/noaa.oisst.v2.highres/sst.day.mean.ltm.1991-2020.nc
   then: `python pipeline/calibrate_daily.py --ltm <path>` -> commit `pipeline/daily_clim.npz`.
2. Rewrite `src/plugin.svelte` for v2 (old one still targets v1 and will not compile):
   tabs ENSO / Ocean / Atmosphere; ENSO readings table (OISST 7-day, CDAS, CPC weekly,
   CPC monthly, ERSSTv6 + ONI/RONI/ICEN); grids per basin; map source + layer toggles;
   auto-refresh every 15 min and on open if >10 min old; MJO "open MJO plugin" button.
3. Run the pipeline locally (`--skip-gefs` first), check values vs CPC, svelte-check, build,
   test in the harness / on windy.com via W.ExternalSveltePlugin.
4. Workflow: cron every 6 h ('10 */6 * * *' + '40 14 * * *'); merge to main, push, run.
5. `start-windy-plugins.bat`: install from GitHub Pages by default (localhost only with `dev`)
   -- the saved localhost install is the likely cause of "plugin not opening".
