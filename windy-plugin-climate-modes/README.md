# windy-plugin-climate-modes — equatorial modes & oscillations for Windy.com

A [Windy.com](https://www.windy.com) plugin with the state and ensemble forecasts of the
main climate modes. A companion to the [MJO plugin](https://github.com/Kauswai/MJO).

## What it shows (v2)

Three tabs; click any card, table row or map label for its graph (observed record, official
series, daily OISST / CDAS lines, CFSv2 or GEFS ensemble members, spread and mean, NMME models).

**ENSO** – official RONI and ONI (NOAA CPC, ERSSTv6), Peru's ICEN (computed), and a readings
table of Niño 1+2 / 3 / 3.4 / 4 and relative Niño 3.4 from five sources: OISST (7-day mean),
CDAS SST (latest day, runs cooler than OISST), CPC weekly OISST, CPC monthly OISST and ERSSTv6.
*Ocean dynamics*: warm water volume (PMEL), equatorial 0–300 m heat content (CPC GODAS), a
Kelvin-wave Hovmöller (GODAS pentads, 0–300 m, 2°S–2°N) and a westerly-wind-burst Hovmöller
(GEFS 850 hPa zonal wind anomaly, 5°S–5°N, with the 16-day ensemble-mean forecast), and an
interactive depth section of equatorial Pacific temperature anomaly (GODAS pentads, 5°S–5°N, 0–459 m,
with the 20 °C isotherm and its 1991–2020 normal; slider and play through the last year).

*Eastness* (card beside Wind bursts): the ENSO Longitude Index (Williams & Patricola 2018): the mean longitude of Pacific
SST above the tropical-mean SST, from daily OISST v2.1 (15-day mean), drawn for every year since 1982
against the 1991–2020 normal, with a year to compare, rank for the date and closest analogue years.

**Ocean modes** – Indian Ocean: IOD, IOBM, Ningaloo Niño, SIOD · Atlantic: Atlantic Niño, AMM,
Benguela Niño, Dakar Niño, SASD, AMO · Pacific: PDO, IPO (TPI), NPGO, PMM, SPMM region,
California Niño, Chile Niño. Daily OISST / CDAS, monthly ERSSTv6, CFSv2 9-month forecast;
official series overlaid where published (NCEI PDO, PSL TPI, Vimont PMM / AMM, NPGO).

**Atmosphere** – AO, NAO, PNA, SAM (CPC daily + GEFS), SOI and equatorial SOI (CPC), AAM (GEFS,
with NASA's observed AAM), MJO amplitude (from the MJO plugin's feed,
with its GEFS or ECMWF ensemble forecast).
*Stratosphere*: QBO at 50 hPa (GEFS daily + CPC 50 / 30 hPa monthly) and a QBO time–height
section (Singapore radiosondes 70–10 hPa monthly, GEFS 100–1 hPa daily + forecast); polar vortex
at 10 and 50 hPa, 60°N; 10 hPa polar-cap temperature; wave-1 and wave-2 amplitude of 10 hPa
height at 60°N; 45-day mean 100 hPa heat flux 45–75°N. GEFS members are drawn over NASA's
observed series (MERRA-2 / GEOS-FP), its GEOS-FP forecast and its 1979–2026 climatology
(mean, 10–90 %).

**Map** – regional boxes coloured by SST anomaly (ENSO regions, IOD & Atlantic Niño, coastal
Niños, subtropical dipoles), from OISST 7-day, CDAS latest, ERSSTv6 month or a CFSv2 forecast
month. Data refreshes every 6 hours; the plugin re-checks every 15 minutes while open.

**Notes** (like the MJO plugin's) — under each mode's graph: what it did over the past week or
month, its recent history (time in phase, peak, rank of the latest month in the record since
1950), what the ensemble expects, and the physical reasons usually given for such behaviour, with
literature sources. Below them, the latest expert commentary is quoted where an agency publishes
one that keeps updating: NOAA CPC's ENSO Diagnostic Discussion and Monthly Ocean Briefing (bullets
on Niño 1+2, PDO, IOD, Indian Ocean basin warming, Atlantic Niño, AMM, AMO, NAO, coastal Niños,
warm water volume, Kelvin waves and wind bursts), the Bureau of Meteorology's Climate Driver
Update (ENSO, IOD, SAM) and CPC's Global Tropics Hazards Outlook (MJO, from the MJO feed). The
ENSO tab shows the ENSO notes; the Ocean and Atmosphere tabs list every mode's latest commentary.
Commentary older than about 1.6 × its usual interval is flagged as possibly outdated.

## How it works

```
┌─────────────── GitHub Actions (every 6 hours) ─────────────┐       ┌──── windy.com ──────────┐
│ pipeline/modes_pipeline.py                                  │       │ windy-plugin-climate-   │
│  • NOAA OISST v2.1 + CDAS daily SST (AWS / NOMADS)          │       │ modes                   │
│  • NOAA ERSST v6 monthly SST (PSL)                          │──────▶│  fetch modes.json       │
│  • NCEP CFSv2 + NMME real-time anomalies (CPC FTP)          │ Pages │  cards / graphs         │
│  • CPC indices (ONI, RONI, SOI, QBO, AO/NAO/PNA/AAO + GEFS) │ (CORS)│  map boxes & labels     │
│  • GEFS U-wind → AAM, QBO, polar vortex (AWS open data)     │       │                         │
└─────────────────────────────────────────────────────────────┘       └─────────────────────────┘
```

None of these servers send CORS headers (and most forecasts are only published as
images), so a small pipeline turns them into one `modes.json` on GitHub Pages.

- **SST indices** are computed identically from ERSST v6 (observed) and from every CFSv2
  member (NMME anomalies vs the model's own 1991–2020 hindcasts), on the ERSST 2° grid.
  Points that are ice-covered in the climatology are left out (model skin temperature over
  ice is not SST).
- **PDO / PMM** are projections onto patterns regressed onto the official indices
  (`pipeline/calibrate.py` → `patterns.json`); PMM first removes the local regression on the
  cold-tongue index, as in Chiang & Vimont (2004), after removing the 60°S–60°N mean so the warming trend does not leak in (otherwise recent values ran ~+2 too high).
- **AMO** uses the Trenberth & Shea (2006) definition: North Atlantic 0–60°N minus the
  60°S–60°N mean, which removes the global warming trend without arbitrary detrending.
- **AAM** = (2πa³/g) ∫∫ [u] cos²φ dφ dp on the 12 GEFS pressure levels; anomaly vs NASA's
  MERRA-2 1991–2020 daily climatology (mean + 4 harmonics) after a fixed GEFS − MERRA-2
  offset of −0.185×10²⁵ kg m² s⁻¹, fitted on 224 days in Jan 2025 – Nov 2026
  (`pipeline/calibrate_aam.py`; r = 0.993, residual 0.26×10²⁵ ≈ 0.2σ). A single offset
  predicted a held-out year better than offset + slope or seasonal terms. Lines at
  ±1σ = 1.23×10²⁵ (MERRA-2). NASA's observed AAM (MERRA-2, then GEOS-FP adjusted to
  MERRA-2 over the last year) is overlaid, and each run reports the GEFS-vs-NASA agreement.
- **Stratosphere**: each GEFS file is reduced to zonal-mean u (QBO 5°S–5°N at 100–1 hPa from
  the pgrb2a + pgrb2b files; 60°N at 10 and 50 hPa), 60–90°N mean T at 10 hPa, the wave-1 / 2
  amplitude of 10 hPa height at 60°N and [v*T*] at 100 hPa (45–75°N, then a 45-day mean as
  NASA plots it). A wind reversal at 10 hPa, 60°N is the standard major-SSW definition
  (Charlton & Polvani 2007).
- **Westerly wind bursts**: 850 hPa u, 5°S–5°N, 2.5° longitudes, anomaly vs the NCEP/NCAR R1
  1991–2020 monthly climatology (mean + 2 harmonics per longitude).

**Verification** (`pipeline/calibrate.py`, values also shown in the plugin):

| Index | Compared with | r |
| --- | --- | --- |
| Niño 3.4 (3-month mean) | CPC ONI 1982–2025 | 0.995 |
| Relative Niño 3.4 | CPC RONI 1982–2025 | 0.999 |
| IPO (TPI) | PSL TPI | 0.992 |
| PDO | NCEI PDO 1950–2026 | 0.953 (0.961 since 2000) |
| PMM | Chiang & Vimont PMM SST 1950–2026 | 0.921 (0.936 since 2000) |
| DMI | HadISST DMI (PSL) 1982–2025 | 0.903 (different SST analysis) |
| AMO | PSL (Enfield, Kaplan SST, detrended) 1950–2023 | 0.785 (different definition) |

These correlations show the indices reproduce the official series. They say nothing about
how well CFSv2 or GEFS *forecast* them; for that see CPC's
[NMME skill pages](https://www.cpc.ncep.noaa.gov/products/NMME/).

## Setup

### 1. Publish the data (GitHub Pages)

The workflows live at the repository root (`.github/workflows/`) and run inside
`windy-plugin-climate-modes/`.

1. The repository must be **public** (GitHub Pages on free accounts needs that).
2. *Settings → Pages → Build and deployment → Source: **GitHub Actions***.
3. *Actions → update-modes-data → Run workflow* (it then runs every 6 hours, at about 01:10, 07:10, 13:10 and 19:10 UTC, plus 14:40 UTC).
   GitHub often starts scheduled runs late.
   The first run downloads several GB (180 days of OISST / CDAS, GEFS, ERSST, NMME) and takes
   up to an hour; later runs use the cache.
4. The data is then at <https://kauswai.github.io/OceanicAndAtmosphericModes/modes.json>, which is already
   the plugin's `DEFAULT_DATA_URL` ([src/modes.ts](src/modes.ts)). It can be changed in the
   plugin under *Data source*.

### 2. Develop the plugin

```bash
npm i
npm run data      # optional: build public/modes.json locally (Python + pipeline/requirements.txt)
npm start         # serves https://localhost:9998/plugin.js (+ modes.json)
```

Open <https://localhost:9998/plugin.js> once and accept the self-signed certificate, then go
to <https://www.windy.com/developer-mode> and load `https://localhost:9998/plugin.js`.
The plugin reads the published data by default; set *Data source* to
`https://localhost:9998/modes.json` to test a local build.
`python pipeline/modes_pipeline.py --skip-gefs` skips the slow GEFS part (AAM, QBO, vortex).

On Windows use `npm run build:win` instead of `npm run build`.

### 3. Publish the plugin

Add a `WINDY_API_KEY` repository secret and run the **publish-plugin** workflow (or
see <https://docs.windy-plugins.com/>). Optionally add `src/screenshot.jpg` for the gallery.

## Pipeline files

| File | Purpose |
| --- | --- |
| `pipeline/modes_pipeline.py` | daily job → `modes.json` |
| `pipeline/sst_indices.py` | index regions and formulas (shared by obs and forecasts) |
| `pipeline/aam.py` | GEFS AAM, QBO profile, vortex, waves, heat flux, 850 hPa wind; NASA references |
| `pipeline/ocean_dyn.py` | WWV, heat content, GODAS Kelvin-wave section, Singapore QBO |
| `pipeline/eli.py` | ENSO Longitude Index from daily OISST (PSL OPeNDAP); history 1982 on in `eli_history.json` |
| `pipeline/ocean_section.py` | GODAS equatorial depth section → `section.json`; 1991–2020 climatology in `godas_clim.npz` |
| `pipeline/commentary.py` | expert commentary: CPC ENSO discussion, CPC Monthly Ocean Briefing (PDF), BoM Climate Driver Update, tagged by mode |
| `pipeline/calibrate.py` | fits `patterns.json` (PDO, PMM) and validates all SST indices (run once) |
| `pipeline/calibrate_aam.py` | fits `aam_calibration.json`: AAM climatology / offset vs NASA MERRA-2, 850 hPa wind climatology (run once) |

## Data sources & credits

- NOAA **OISST v2.1** and **ERSST v6**, via NOAA PSL; CDAS SST from NCEP
- **NCEP CFSv2** and the **North American Multi-Model Ensemble** (CanESM5, GEM5.2-NEMO,
  NASA GEOS-S2S, NCAR CESM1 / CCSM4), real-time anomalies from NOAA CPC
- NOAA **CPC** AO, NAO, PNA and AAO indices and their GEFS forecasts
- NOAA **GEFS** via the [NOAA Open Data Dissemination program on AWS](https://registry.opendata.aws/noaa-gefs/)
- NCEP/NCAR Reanalysis 1 climatology, NOAA PSL
- **NASA GSFC** AAM series (MERRA-2, GEOS-FP) and **NASA Ozone Watch** stratosphere series
- NOAA **PMEL** warm water volume; NOAA **CPC GODAS** heat content and equatorial section
- **FU Berlin / KIT** QBO data (Singapore radiosondes)
- Reference indices: CPC ONI, NCEI PDO, D. Vimont's PMM, PSL DMI / AMO
- Chiang & Vimont (2004) *J. Climate* 17, 4143; Trenberth & Shea (2006) *GRL* 33, L12704;
  Saji et al. (1999) *Nature* 401, 360; Weickmann & Berry (2007) *MWR* 135, 2075

`modes.json`: `daily {dates, series{nino34,…,dmi,atl3}}`, `monthly {months, series, official}`,
`seasonal {init, months, members{key: [member][lead]}, mean, models{model: {key: [lead]}}}`,
`tele {ao|nao|pna|sam|aam: {obs {dates, values}, forecast {init, dates, members, mean}}}`.

## Changelog

- **2.3.2** (Dec 2026): security: hover boxes show data as plain text instead of HTML, links from the data
  must be https, dev server only reachable from this computer.
- **2.3.1** (Dec 2026): Eastness moved from its own tab to a card beside Wind bursts on the ENSO tab.
- **2.3.0** (Dec 2026): Eastness tab (ENSO Longitude Index since 1982, compare years, analogues)
  and an interactive equatorial OHC depth section with the 20 °C isotherm (loaded from `section.json`).
  MJO graph: choice of GEFS or ECMWF ensemble. Fixes: forecast lines break at missing values, the
  map overlay waits for Windy's map and can be retried, missing GEFS members or analyses no longer
  blank a section, and subtropical-dipole commentary is no longer tagged as IOD.
- **2.2.0** (Dec 2026): notes for every mode in the style of the MJO plugin (past week / latest,
  recent history with record ranks since 1950, forecast, physical reasons with sources) and quoted
  expert commentary from NOAA CPC and the Bureau of Meteorology; per-tab commentary lists.
- **2.1.1** (Dec 2026): heatmaps (Kelvin waves, wind bursts, QBO profile) now draw when first
  opened; polar-cap temperature and wave amplitudes use their own value range instead of starting at 0.
- **2.1.0** (Dec 2026): ENSO ocean dynamics (WWV, heat content, Kelvin-wave and westerly-wind-burst
  Hovmöllers); QBO time–height section; stratosphere diagnostics (50 hPa vortex, polar-cap
  temperature, wave 1 / 2, 100 hPa heat flux) with NASA observed series and climatology; AAM
  re-based on NASA MERRA-2 with a 224-day GEFS offset fit and NASA AAM overlaid.
- **2.0.1** (Dec 2026): code licensed GPL-3.0-or-later; data terms listed in `DATA-SOURCES.md`; panel scroll fix; data loader ignores stale saved URLs.
- **2.0.0** (Dec 2026): ENSO / Ocean / Atmosphere tabs, RONI headline on ERSST v6, OISST / CDAS / CPC readings, ~30 modes, 6-hourly data.
- **1.0.0** (Oct 2026): first release: ENSO, IOD and Atlantic Niño on the map; AO, NAO, PNA, SAM, AAM, PDO, AMO, PMM graphs.

## License

Code: © 2026 Kauswai, [GPL-3.0-or-later](../LICENSE). Data: each provider's own terms, listed in
[DATA-SOURCES.md](../DATA-SOURCES.md).
