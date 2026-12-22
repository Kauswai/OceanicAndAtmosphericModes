import type { ExternalPluginConfig } from '@windy/interfaces';

const config: ExternalPluginConfig = {
    name: 'windy-plugin-climate-modes',
    version: '2.3.1',
    icon: '🌊',
    title: 'Climate modes & oscillations',
    description:
        'ENSO (RONI, ONI, OISST / CDAS / CPC Niño readings), IOD, Atlantic and coastal Niños on the map, ' +
        'plus ~30 ocean and atmosphere modes (PDO, IPO, AMO, PMM, AMM, SIOD, AO, NAO, SAM, SOI, QBO, ' +
        'polar vortex, AAM, MJO) with GEFS / CFSv2 ensemble forecasts, notes and NOAA / BoM expert commentary.',
    author: 'Kauswai',
    repository: 'https://github.com/Kauswai/OceanicAndAtmosphericModes',
    desktopUI: 'rhpane',
    desktopWidth: 460,
    mobileUI: 'fullscreen',
    routerPath: '/climate-modes',
    private: false,
};

export default config;
