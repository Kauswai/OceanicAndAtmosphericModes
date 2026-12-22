# Licensing: code vs. data

## The code: GPL-3.0-or-later

The source code in this repository was written for this project. That covers the Windy plugin
(`windy-plugin-climate-modes/src/`), the Python data pipeline
(`windy-plugin-climate-modes/pipeline/*.py`), the GitHub Actions workflows and the build
configuration. It is licensed under the **GNU General Public License, version 3 or (at your option) any later version**: see
[LICENSE](LICENSE).

```
Copyright (C) 2026 Kauswai

This program is free software: you can redistribute it and/or modify it under the terms of
the GNU General Public License as published by the Free Software Foundation, either version 3
of the License, or (at your option) any later version.

This program is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY;
without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.
See the GNU General Public License for more details.
```

## The data: each provider's own terms

The GPL covers only the code above. It does **not** apply to, claim any rights over, or change
the terms of the data that the pipeline downloads. That data stays under its providers' own
licences, terms of use and citation requests. The same goes for the published `modes.json` and
for the derived files kept in the repository (`pipeline/daily_clim.npz`,
`pipeline/patterns.json`, `pipeline/aam_calibration.json`, `pipeline/eli_history.json`,
`pipeline/godas_clim.npz`), as far as they are built from that
data.

| Provider | Data used | Terms |
| --- | --- | --- |
| NOAA PSL | ERSST v6, OISST v2.1 climatology and daily OISST (ENSO Longitude Index), GODAS potential temperature (1991–2020 climatology), NCEP/NCAR Reanalysis 1 (850 hPa wind climatology), TPI, DMI and AMO reference series | Citation and use notes on each [PSL dataset page](https://psl.noaa.gov/data/gridded/) |
| NOAA NCEI | OISST v2.1 (Climate Data Record), PDO index | [NOAA data licence](https://www.ncei.noaa.gov/access/metadata/landing-page/bin/iso?id=gov.noaa.ncdc:C00844) |
| NOAA CPC | ONI, RONI, weekly and monthly Niño indices, SOI, equatorial SOI, QBO, AO / NAO / PNA / AAO and their GEFS forecasts, CFSv2 and NMME real-time anomalies | [NWS disclaimer and use](https://www.weather.gov/disclaimer) |
| NOAA NCEP | GEFS, CFS / CDAS SST, via NOMADS and the [NOAA Open Data Dissemination program on AWS](https://registry.opendata.aws/collab/noaa/) | [NOAA ODD terms](https://www.noaa.gov/information-technology/open-data-dissemination) |
| NMME partners | Model forecasts: CanESM5 and GEM5.2-NEMO (ECCC), NASA GEOS-S2S, NCAR CESM1 / CCSM4, distributed by NOAA CPC | Each modelling centre's terms; see [NMME](https://www.cpc.ncep.noaa.gov/products/NMME/) |
| NOAA PMEL | Warm water volume (GTMBA) | Credit NOAA PMEL GTMBA ([GTMBA](https://www.pmel.noaa.gov/gtmba/)); [NOAA disclaimer](https://www.noaa.gov/disclaimer) |
| NOAA CPC | GODAS equatorial heat content index and pentad equatorial temperature section | [NWS disclaimer and use](https://www.weather.gov/disclaimer) |
| NASA GSFC | Atmospheric angular momentum series (MERRA-2, GEOS-FP); Ozone Watch stratosphere series and climatologies (MERRA-2 / GEOS-FP) | [NASA data and media use](https://www.nasa.gov/nasa-brand-center/images-and-media/); credit NASA GSFC / GMAO |
| FU Berlin / KIT | Monthly QBO zonal wind at Singapore (Canton, Gan before) | Cite Naujokat (1986), *J. Atmos. Sci.* 43, 1873, and the FU Berlin / KIT QBO data set |
| NOAA CPC | Expert commentary quoted in the notes: ENSO Diagnostic Discussion, Monthly Ocean Briefing (global ocean monitoring), Global Tropics Hazards Outlook (via the MJO feed) | US Government work, public domain; [NWS disclaimer and use](https://www.weather.gov/disclaimer) |
| Bureau of Meteorology (Australia) | Climate Driver Update text on ENSO, IOD and SAM, quoted in the notes | Bureau of Meteorology, © Commonwealth of Australia. Licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); see the [BoM copyright notice](https://www.bom.gov.au/other/copyright.shtml) |
| ECMWF | IFS ensemble (ENS) open data behind the ECMWF MJO forecast, computed by the MJO plugin and read from its feed | © ECMWF, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); see the [ECMWF open data terms](https://www.ecmwf.int/en/forecasts/datasets/open-data). Modified: converted to MJO indices |
| D. Vimont, UW–Madison | PMM and AMM indices | Cite Chiang & Vimont (2004), *J. Climate* 17, 4143 |
| E. Di Lorenzo, o3d.org | NPGO index | Cite Di Lorenzo et al. (2008), *GRL* 35, L08607 |

Most NOAA data are works of the US Government and generally carry no copyright in the United
States, but NOAA asks users to credit the source. Some datasets ask for a specific citation,
listed on their pages. If a provider changes its terms, its terms win; check them before
redistributing the data.

## Other software and services

- **Windy.com**: the plugin runs inside Windy and uses its plugin API, map and layers, all
  under [Windy's terms of use](https://account.windy.com/agreements/windy-terms-of-use). The
  GPL doesn't cover Windy's code or data.
- **npm and Python packages** (Svelte, Rollup, Windy plugin tooling, NumPy, xarray, cfgrib,
  etc.): each is under its own licence, as stated in the package. They are downloaded at build
  time and not stored in this repository.
- **MJO feed**: the MJO amplitude comes from the companion [MJO](https://github.com/Kauswai/MJO)
  project's published data, which is under that project's own terms.

This summary is a convenience, not legal advice.
