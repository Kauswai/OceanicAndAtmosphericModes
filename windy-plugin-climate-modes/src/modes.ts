/**
 * Data model of modes.json v2 (written by pipeline/modes_pipeline.py), the definitions of
 * every mode / oscillation, and helpers shared by the panel, the chart and the map layer.
 */

export const DEFAULT_DATA_URL = 'https://kauswai.github.io/OceanicAndAtmosphericModes/modes.json';

/** Served by `npm start` (rollup dev server) from public/modes.json */
export const DEV_DATA_URL = 'https://localhost:9998/modes.json';

/** The MJO plugin's data (same GitHub account, CORS enabled) */
export const MJO_DATA_URL = 'https://kauswai.github.io/MJO/mjo.json';

const DATA_URL_STORAGE_KEY = 'windy-plugin-climate-modes:data-url';

export type Num = number | null;

export interface DailySource {
    source: string;
    dates: string[];
    preliminaryFrom: string | null;
    series: Record<string, Num[]>;
}

export interface RefLine {
    name: string;
    source?: string;
    dates: string[];
    values: Num[];
}

export interface TeleBlock {
    sigma?: number;
    climMonthly?: number[];
    /** independent observed series (NASA) */
    reference?: RefLine;
    /** NASA GEOS-FP short forecast */
    refForecast?: RefLine;
    /** daily climatology: mean and 10 / 90 % */
    climBand?: { name: string; dates: string[]; mean: Num[]; p10: Num[]; p90: Num[] };
    obs: { source: string; dates: string[]; values: Num[] };
    forecast: { model: string; source: string; init: string; dates: string[]; members: Num[][]; mean: Num[] };
}

/** rank of the latest month in the full record (computed by the pipeline) */
export interface RecordRank {
    since: string;
    latest: string;
    hiMonth: number;
    loMonth: number;
    nMonth: number;
    hiAll: number;
    loAll: number;
    nAll: number;
}

export interface OfficialSeries {
    name: string;
    source: string;
    months: string[];
    values: Num[];
    record?: RecordRank;
}

/** gridded time series drawn as a heatmap (Hovmöller / time-height) */
export interface HeatSpec {
    name: string;
    source: string;
    unit: string;
    /** 'lon': x = longitude, y = time (Hovmöller); 'hPa': x = time, y = pressure */
    axis: 'lon' | 'hPa';
    times: string[];
    ys: number[];
    values: Num[][];
    forecastFrom?: string;
}

/** Commentary item written by the pipeline (data.notes) */
export interface ExpertNote {
    id: string;
    source: string;
    title: string;
    url: string;
    issued: string | null;
    next?: string | null;
    status?: string | null;
    headline?: string | null;
    cadenceDays: number;
    license: string;
    modes: string[];
    paragraphs: string[];
    bullets?: boolean;
}

/** Equatorial Pacific depth section, published as section.json (written by pipeline/ocean_section.py) */
export interface SectionData {
    name: string;
    source: string;
    unit: string;
    /** anomalies are stored as integers; multiply by scale */
    scale: number;
    lons: number[];
    depths: number[];
    dates: string[];
    anom: Num[][][];
    d20: Num[][];
    d20clim: Num[][];
}

/** Latest-pentad summary of the section, kept in modes.json for the card */
export interface SectionSummary {
    date: string;
    max: number;
    maxLon: number;
    maxDepth: number;
    d20East: Num;
    d20West: Num;
}

/** ENSO Longitude Index (written by pipeline/eli.py) */
export interface EliData {
    name: string;
    source: string;
    method: string;
    climYears: [number, number];
    /** 366 values, leap calendar (Feb 29 at index 59) */
    clim: Num[];
    /** per year, one value per calendar day (365 / 366) */
    years: Record<string, Num[]>;
    latest: { date: string; value: Num };
}

export interface ModesData {
    version: number;
    generated: string;
    daily: { oisst?: DailySource; cdas?: DailySource } | null;
    weekly: { abs?: { source: string; dates: string[]; series: Record<string, Num[]> }; rel?: { source: string; dates: string[]; series: Record<string, Num[]> } };
    monthly: { source: string; months: string[]; series: Record<string, Num[]>; records?: Record<string, RecordRank> };
    official: Record<string, OfficialSeries>;
    seasonal: {
        model: string;
        source: string;
        init: string;
        months: string[];
        members: Record<string, Num[][]>;
        mean: Record<string, Num[]>;
        models: Record<string, Record<string, Num[]>>;
    } | null;
    tele: Record<string, TeleBlock | null>;
    hov?: Record<string, HeatSpec>;
    notes?: ExpertNote[];
    validation?: Record<string, number>;
    eli?: EliData | null;
    section?: SectionSummary | null;
}

export type MjoModelKey = 'gefs' | 'ecmwf';

export interface MjoForecast {
    model?: string;
    init: string;
    dates: string[];
    members: [number, number][][];
    mean: [number, number][];
}

/** MJO plugin data, only the parts used here */
export interface MjoData {
    analysis: { days: { d: string; x: number; y: number }[] };
    forecast: MjoForecast;
    forecasts?: Partial<Record<MjoModelKey, MjoForecast>>;
    commentary?: { source: string; url: string; issued: string | null; paragraphs: string[] } | null;
}

export type Group = 'enso' | 'ocean' | 'atmos';

export interface MapBox {
    /** key of the box in the daily / monthly series */
    key: string;
    box: [number, number, number, number];
    /** box label used for map tags and overlay readings */
    tag?: string;
}

export interface ModeDef {
    id: string;
    group: Group;
    /** sub-heading inside the group (basin) */
    section?: string;
    short: string;
    name: string;
    unit: string;
    /** values far from zero (e.g. temperature in K): no zero line, fill or zero in the y range */
    absolute?: boolean;
    threshold: number;
    levels: number[];
    pos: string;
    neg: string;
    neutral: string;
    description: string;
    /** series key in daily (OISST / CDAS), monthly (ERSSTv6) and seasonal (CFSv2) blocks */
    key?: string;
    /** tele block key: daily observations + GEFS forecast */
    tele?: string;
    /** official series used as the main record when nothing is computed */
    primaryOfficial?: string;
    /** official series drawn for comparison */
    officials?: string[];
    /** strength wording (by |value| thresholds, ascending) */
    strengths?: [number, string][];
    /** drawn on the main map */
    /** label: full clickable label at that point; without it each box gets a small value tag */
    map?: { layer: MapLayerId; boxes: MapBox[]; label?: [number, number]; above?: boolean; valueKey?: string };
    mjo?: boolean;
    /** heatmap blocks (data.hov keys) drawn instead of a line graph */
    heat?: string[];
    /** custom view instead of a graph: the GODAS depth section (section.json) or the ENSO Longitude Index */
    view?: 'section' | 'eli';
}

export type MapLayerId = 'enso' | 'tropical' | 'coastal' | 'dipoles';

export const MAP_LAYERS: { id: MapLayerId; label: string }[] = [
    { id: 'enso', label: 'ENSO regions' },
    { id: 'tropical', label: 'IOD & Atlantic Niño' },
    { id: 'coastal', label: 'Coastal Niños' },
    { id: 'dipoles', label: 'Subtropical dipoles' },
];

const ENSO_STRENGTH: [number, string][] = [
    [0.5, 'weak'],
    [1, 'moderate'],
    [1.5, 'strong'],
    [2, 'very strong'],
];
const SIMPLE_STRENGTH = (weak: number, strong: number): [number, string][] => [
    [weak, 'weak'],
    [strong, 'strong'],
];

export const MODES: ModeDef[] = [
    // ------------------------------------------------------------------ ENSO
    {
        id: 'roni',
        group: 'enso',
        short: 'Rel. Niño 3.4',
        name: 'ENSO · relative Niño 3.4 (RONI basis)',
        unit: '°C',
        key: 'rnino34',
        threshold: 0.5,
        levels: [1, 1.5, 2],
        pos: 'El Niño',
        neg: 'La Niña',
        neutral: 'ENSO-neutral',
        strengths: ENSO_STRENGTH,
        officials: ['roni', 'cpc_rel_nino34'],
        description:
            "NOAA CPC's official ENSO index since Feb 2026: Niño 3.4 minus the 20°S–20°N tropical mean, " +
            'rescaled to the variance of Niño 3.4 (RONI = its 3-month mean). Removes the tropics-wide warming, ' +
            'so it measures how much warmer the central Pacific is than the rest of the tropics.',
        map: {
            layer: 'enso',
            boxes: [{ key: 'nino34', box: [-5, 5, 190, 240], tag: 'Niño 3.4 (absolute)' }],
            label: [11, 215],
            above: true,
            valueKey: 'rnino34',
        },
    },
    {
        id: 'nino34',
        group: 'enso',
        short: 'Niño 3.4',
        name: 'ENSO · Niño 3.4 (absolute)',
        unit: '°C',
        key: 'nino34',
        threshold: 0.5,
        levels: [1, 1.5, 2],
        pos: 'El Niño',
        neg: 'La Niña',
        neutral: 'ENSO-neutral',
        strengths: ENSO_STRENGTH,
        officials: ['oni', 'cpc_oi_nino34'],
        description:
            'SST anomaly in 5°S–5°N, 170°W–120°W against 1991–2020. ONI is its 3-month mean (ERSSTv6). ' +
            'Includes the background warming of the whole tropics, so it runs higher than RONI.',
    },
    {
        id: 'nino3',
        group: 'enso',
        short: 'Niño 3',
        name: 'ENSO · Niño 3',
        unit: '°C',
        key: 'nino3',
        threshold: 0.5,
        levels: [1, 2],
        pos: 'Warm',
        neg: 'Cold',
        neutral: 'Neutral',
        officials: ['cpc_oi_nino3', 'cpc_rel_nino3'],
        description: 'SST anomaly in 5°S–5°N, 150°W–90°W: the eastern Pacific cold tongue.',
        map: { layer: 'enso', boxes: [{ key: 'nino3', box: [-5, 5, 210, 270], tag: 'Niño 3' }] },
    },
    {
        id: 'nino4',
        group: 'enso',
        short: 'Niño 4',
        name: 'ENSO · Niño 4',
        unit: '°C',
        key: 'nino4',
        threshold: 0.5,
        levels: [1],
        pos: 'Warm',
        neg: 'Cold',
        neutral: 'Neutral',
        officials: ['cpc_oi_nino4', 'cpc_rel_nino4'],
        description: 'SST anomaly in 5°S–5°N, 160°E–150°W: the western / central Pacific warm pool edge (CP El Niño).',
        map: { layer: 'enso', boxes: [{ key: 'nino4', box: [-5, 5, 160, 210], tag: 'Niño 4' }] },
    },
    {
        id: 'nino12',
        group: 'enso',
        short: 'Niño 1+2',
        name: 'ENSO · Niño 1+2 / Peru coastal (ICEN)',
        unit: '°C',
        key: 'nino12',
        threshold: 0.4,
        levels: [1, 1.7, 3],
        pos: 'Coastal El Niño',
        neg: 'Coastal La Niña',
        neutral: 'Neutral',
        strengths: [
            [0.4, 'weak'],
            [1, 'moderate'],
            [1.7, 'strong'],
            [3, 'extraordinary'],
        ],
        officials: ['cpc_oi_nino12', 'cpc_rel_nino12', 'icen'],
        description:
            'SST anomaly in 0–10°S, 90°W–80°W off Peru and Ecuador. ICEN (Peru, ENFEN) is its 3-month mean; categories ' +
            'weak ≥0.4, moderate ≥1.0, strong ≥1.7, extraordinary ≥3.0 °C. ICEN here is computed from ERSSTv6.',
        map: { layer: 'enso', boxes: [{ key: 'nino12', box: [-10, 0, 270, 280], tag: 'Niño 1+2' }] },
    },
    // ------------------------------------------------------------------ Indian Ocean
    {
        id: 'wwv',
        group: 'enso',
        section: 'Ocean dynamics',
        short: 'WWV',
        name: 'Warm water volume',
        unit: '10¹⁴ m³',
        primaryOfficial: 'wwv',
        threshold: 1,
        levels: [2.5],
        pos: 'Recharged',
        neg: 'Discharged',
        neutral: 'Near normal',
        description:
            'Volume of water warmer than 20 °C, 5°N–5°S, 120°E–80°W (NOAA PMEL, monthly anomaly). A recharged ' +
            'equatorial Pacific usually leads El Niño by 6–9 months; El Niño then discharges it (recharge oscillator).',
    },
    {
        id: 'hc',
        group: 'enso',
        section: 'Ocean dynamics',
        short: 'Heat content',
        name: 'Equatorial upper-ocean heat content · 180–100°W',
        unit: '°C',
        primaryOfficial: 'hc',
        officials: ['hc_dateline', 'hc_wide'],
        threshold: 0.5,
        levels: [1.5],
        pos: 'Warm subsurface',
        neg: 'Cool subsurface',
        neutral: 'Near normal',
        description:
            'Mean temperature anomaly of the top 300 m along the equator (NOAA CPC, GODAS, monthly). It leads the ' +
            'surface: the subsurface warms before El Niño and cools first as it ends. 160°E–80°W and 130°E–80°W overlaid.',
    },
    {
        id: 'kelvin',
        group: 'enso',
        section: 'Ocean dynamics',
        short: 'Kelvin waves',
        name: 'Oceanic Kelvin waves · 0–300 m, 2°S–2°N',
        unit: '°C',
        heat: ['kelvin'],
        threshold: 0.5,
        levels: [2],
        pos: 'Warm subsurface',
        neg: 'Cool subsurface',
        neutral: 'Near normal',
        description:
            'Hovmöller of the 0–300 m temperature anomaly along the equator (NOAA CPC GODAS pentads; time runs down). ' +
            'Downwelling (warm) Kelvin waves slope eastward, crossing the Pacific in 2–3 months; they are usually ' +
            'forced by westerly wind bursts. Card value: latest pentad, 180–100°W.',
    },
    {
        id: 'ohc',
        group: 'enso',
        section: 'Ocean dynamics',
        short: 'OHC section',
        name: 'Equatorial Pacific heat content · depth section 0–459 m, 5°S–5°N',
        unit: '°C',
        view: 'section',
        threshold: 0.5,
        levels: [4],
        pos: 'Warm subsurface',
        neg: 'Cool subsurface',
        neutral: 'Near normal',
        description:
            'Temperature anomaly along the equator by depth and longitude (NOAA CPC GODAS pentads), with the 20 °C ' +
            'isotherm (a proxy for the thermocline) and its 1991–2020 normal. Move the slider or press play to follow ' +
            'Kelvin waves: a deep, warm thermocline in the east feeds El Niño, a shallow cool one ends it. ' +
            'Card value: warmest anomaly in the latest pentad.',
    },
    {
        id: 'wwb',
        group: 'enso',
        section: 'Ocean dynamics',
        short: 'Wind bursts',
        name: 'Westerly wind bursts · 850 hPa, 5°S–5°N',
        unit: 'm/s',
        heat: ['wwb'],
        threshold: 1.5,
        levels: [4],
        pos: 'Westerly anomaly',
        neg: 'Easterly (trade) anomaly',
        neutral: 'Near normal',
        description:
            'Hovmöller of the 850 hPa zonal wind anomaly along the equator (GEFS analyses, then the 16-day ensemble ' +
            'mean below the dashed line). Westerly bursts (red, often > 5 m/s for days) over the west Pacific force ' +
            'downwelling Kelvin waves; easterly surges do the reverse. Card value: latest analysis, 130°E–180°.',
    },
    {
        id: 'eli',
        group: 'enso',
        section: 'Ocean dynamics',
        short: 'Eastness',
        name: 'Eastness of El Niño · ENSO Longitude Index',
        unit: '°',
        view: 'eli',
        threshold: 3,
        levels: [10],
        pos: 'East of normal',
        neg: 'West of normal',
        neutral: 'Near normal',
        description:
            'Mean longitude of the Pacific water warm enough for deep convection, compared with every year since 1982. ' +
            'Card value: the longitude now, with its shift from the 1991–2020 normal for the date.',
    },
    {
        id: 'iod',
        group: 'ocean',
        section: 'Indian Ocean',
        short: 'IOD',
        name: 'Indian Ocean Dipole · DMI',
        unit: '°C',
        key: 'dmi',
        threshold: 0.4,
        levels: [0.8],
        pos: 'Positive IOD',
        neg: 'Negative IOD',
        neutral: 'IOD-neutral',
        strengths: SIMPLE_STRENGTH(0.4, 0.8),
        description:
            'Western box (10°S–10°N, 50–70°E) minus eastern box (10°S–0°, 90–110°E). Beyond ±0.4 °C a positive / ' +
            'negative IOD (BoM). Peaks Sep–Nov and collapses with the December monsoon reversal.',
        map: {
            layer: 'tropical',
            boxes: [
                { key: 'iod_w', box: [-10, 10, 50, 70], tag: 'IOD west' },
                { key: 'iod_e', box: [-10, 0, 90, 110], tag: 'IOD east' },
            ],
            label: [-12, 80],
            above: false,
        },
    },
    {
        id: 'iobm',
        group: 'ocean',
        section: 'Indian Ocean',
        short: 'IOBM',
        name: 'Indian Ocean basin mode',
        unit: '°C',
        key: 'iobm',
        threshold: 0.2,
        levels: [0.4],
        pos: 'Basin warm',
        neg: 'Basin cool',
        neutral: 'Neutral',
        description:
            'Tropical Indian Ocean mean (20°S–20°N, 40–110°E). Warms 3–6 months after an El Niño peak and acts as a ' +
            '“capacitor”: NW Pacific anticyclone, more mei-yu / baiu rain, fewer NW Pacific typhoons.',
    },
    {
        id: 'nni',
        group: 'ocean',
        section: 'Indian Ocean',
        short: 'Ningaloo',
        name: 'Ningaloo Niño (Western Australia)',
        unit: '°C',
        key: 'nni',
        threshold: 0.5,
        levels: [1],
        pos: 'Ningaloo Niño',
        neg: 'Ningaloo Niña',
        neutral: 'Neutral',
        strengths: SIMPLE_STRENGTH(0.5, 1),
        description:
            'SST anomaly 22–32°S, 108°E–coast. Peaks Dec–Mar; driven by a stronger Leeuwin Current and a local ' +
            'wind–SST feedback, often with La Niña or a positive IOD.',
        map: { layer: 'coastal', boxes: [{ key: 'nni', box: [-32, -22, 108, 116] }], label: [-33, 112], above: false },
    },
    {
        id: 'siod',
        group: 'ocean',
        section: 'Indian Ocean',
        short: 'SIOD',
        name: 'Subtropical Indian Ocean Dipole',
        unit: '°C',
        key: 'siod',
        threshold: 0.4,
        levels: [0.8],
        pos: 'Positive SIOD',
        neg: 'Negative SIOD',
        neutral: 'Neutral',
        description:
            'West box (55–65°E, 37–27°S) minus east box (90–100°E, 28–18°S), Behera & Yamagata 2001. Peaks in ' +
            'February; positive = warm south of Madagascar, cool off Australia.',
        map: {
            layer: 'dipoles',
            boxes: [
                { key: 'siod_w', box: [-37, -27, 55, 65], tag: 'SIOD west' },
                { key: 'siod_e', box: [-28, -18, 90, 100], tag: 'SIOD east' },
            ],
            label: [-39, 78],
            above: false,
        },
    },
    // ------------------------------------------------------------------ Atlantic
    {
        id: 'atl',
        group: 'ocean',
        section: 'Atlantic',
        short: 'Atl. Niño',
        name: 'Atlantic Niño · ATL3',
        unit: '°C',
        key: 'atl3',
        threshold: 0.5,
        levels: [1],
        pos: 'Atlantic Niño',
        neg: 'Atlantic Niña',
        neutral: 'Neutral',
        strengths: SIMPLE_STRENGTH(0.5, 1),
        description:
            'Atlantic equatorial mode: SST anomaly in 3°S–3°N, 20°W–0°. Peaks Jun–Aug; affects the West African ' +
            'monsoon and Gulf of Guinea rainfall, and forces La Niña-like Pacific trades.',
        map: { layer: 'tropical', boxes: [{ key: 'atl3', box: [-3, 3, 340, 360] }], label: [-5, 350], above: false },
    },
    {
        id: 'amm',
        group: 'ocean',
        section: 'Atlantic',
        short: 'AMM',
        name: 'Atlantic Meridional Mode (SST)',
        unit: '°C',
        key: 'amm',
        threshold: 0.25,
        levels: [0.5],
        pos: 'Positive AMM',
        neg: 'Negative AMM',
        neutral: 'Neutral',
        officials: ['amm'],
        description:
            'Cross-equatorial SST gradient: tropical North Atlantic (5.5–23.5°N, 57.5–15°W) minus tropical South ' +
            'Atlantic (0–20°S, 30°W–10°E). Positive = ITCZ north, wetter Sahel, more Atlantic hurricanes. ' +
            'Official Chiang & Vimont AMM overlaid (published months late).',
    },
    {
        id: 'aba',
        group: 'ocean',
        section: 'Atlantic',
        short: 'Benguela',
        name: 'Benguela Niño (Angola–Benguela)',
        unit: '°C',
        key: 'aba',
        threshold: 0.5,
        levels: [1],
        pos: 'Benguela Niño',
        neg: 'Benguela Niña',
        neutral: 'Neutral',
        strengths: SIMPLE_STRENGTH(0.5, 1),
        description:
            'SST anomaly 10–20°S, 8°E–coast off Angola and Namibia. Peaks Feb–Apr; mostly forced by equatorial ' +
            'Kelvin waves continuing as coastal trapped waves, often leading the Atlantic Niño by a month.',
        map: { layer: 'coastal', boxes: [{ key: 'aba', box: [-20, -10, 8, 16] }], label: [-21, 10], above: false },
    },
    {
        id: 'dni',
        group: 'ocean',
        section: 'Atlantic',
        short: 'Dakar',
        name: 'Dakar Niño (Senegal–Mauritania)',
        unit: '°C',
        key: 'dni',
        threshold: 0.5,
        levels: [1],
        pos: 'Dakar Niño',
        neg: 'Dakar Niña',
        neutral: 'Neutral',
        strengths: SIMPLE_STRENGTH(0.5, 1),
        description:
            'SST anomaly 10–20°N, 20°W–coast (southern Canary upwelling), Oettli et al. 2016. Grows and peaks ' +
            'Jan–Mar through a coastal Bjerknes feedback.',
        map: { layer: 'coastal', boxes: [{ key: 'dni', box: [10, 20, 340, 346] }], label: [21, 336], above: true },
    },
    {
        id: 'sasd',
        group: 'ocean',
        section: 'Atlantic',
        short: 'SASD',
        name: 'South Atlantic Subtropical Dipole',
        unit: '°C',
        key: 'sasd',
        threshold: 0.4,
        levels: [0.8],
        pos: 'Positive SASD',
        neg: 'Negative SASD',
        neutral: 'Neutral',
        description:
            'SW box (30–40°S, 30–10°W) minus NE box (15–25°S, 20°W–0°), Morioka et al. 2011. Austral summer mode ' +
            'tied to shifts of the South Atlantic High; affects South American and African rainfall.',
        map: {
            layer: 'dipoles',
            boxes: [
                { key: 'sasd_sw', box: [-40, -30, 330, 350], tag: 'SASD southwest' },
                { key: 'sasd_ne', box: [-25, -15, 340, 360], tag: 'SASD northeast' },
            ],
            label: [-41, 345],
            above: false,
        },
    },
    {
        id: 'amo',
        group: 'ocean',
        section: 'Atlantic',
        short: 'AMO',
        name: 'Atlantic Multidecadal Oscillation',
        unit: '°C',
        key: 'amo',
        threshold: 0.1,
        levels: [0.2],
        pos: 'Warm AMO',
        neg: 'Cool AMO',
        neutral: 'Neutral',
        description:
            'North Atlantic (0–60°N, 80°W–0°) SST anomaly minus the 60°S–60°N mean (Trenberth & Shea 2006), so ' +
            'the global warming trend is removed. Warm AMO: more Atlantic hurricanes, wetter Sahel.',
    },
    // ------------------------------------------------------------------ Pacific
    {
        id: 'pdo',
        group: 'ocean',
        section: 'Pacific',
        short: 'PDO',
        name: 'Pacific Decadal Oscillation',
        unit: '',
        key: 'pdo',
        threshold: 0.5,
        levels: [1, 2],
        pos: 'Positive (warm) PDO',
        neg: 'Negative (cool) PDO',
        neutral: 'Neutral',
        officials: ['pdo'],
        description:
            'Leading pattern of North Pacific (20–70°N) SST, on the NCEI PDO scale (computed here from ERSSTv6; ' +
            "NCEI's ERSSTv5 PDO overlaid). Largely reddened ENSO plus Aleutian Low noise and Kuroshio dynamics.",
    },
    {
        id: 'ipo',
        group: 'ocean',
        section: 'Pacific',
        short: 'IPO',
        name: 'Interdecadal Pacific Oscillation · TPI',
        unit: '°C',
        key: 'tpi',
        threshold: 0.5,
        levels: [1],
        pos: 'Positive IPO',
        neg: 'Negative IPO',
        neutral: 'Neutral',
        officials: ['tpi'],
        description:
            'Tripole index (Henley et al. 2015), unfiltered: central equatorial Pacific (10°S–10°N, 170°E–90°W) minus ' +
            'the mean of the NW (25–45°N, 140°E–145°W) and SW (50–15°S, 150°E–160°W) Pacific boxes.',
    },
    {
        id: 'npgo',
        group: 'ocean',
        section: 'Pacific',
        short: 'NPGO',
        name: 'North Pacific Gyre Oscillation',
        unit: '',
        primaryOfficial: 'npgo',
        threshold: 1,
        levels: [2],
        pos: 'Positive NPGO',
        neg: 'Negative NPGO',
        neutral: 'Neutral',
        description:
            'Second mode of North Pacific sea surface height (Di Lorenzo et al. 2008), the ocean expression of the ' +
            'NPO. Controls California Current nutrients; published monthly with a delay of 2–3 months.',
    },
    {
        id: 'pmm',
        group: 'ocean',
        section: 'Pacific',
        short: 'PMM',
        name: 'Pacific Meridional Mode',
        unit: '',
        key: 'pmm',
        threshold: 1.7,
        levels: [3.4],
        pos: 'Positive PMM',
        neg: 'Negative PMM',
        neutral: 'Neutral',
        officials: ['pmm'],
        description:
            'NE-Pacific subtropical SST pattern with the cold-tongue (ENSO) signal removed (Chiang & Vimont 2004 ' +
            'scale). Strongly negative during big El Niños by construction. A positive PMM in spring often precedes ' +
            'El Niño. Official index overlaid (published months late).',
    },
    {
        id: 'spmm',
        group: 'ocean',
        section: 'Pacific',
        short: 'SPMM',
        name: 'South Pacific Meridional Mode region',
        unit: '°C',
        key: 'spmm',
        threshold: 0.5,
        levels: [1],
        pos: 'Positive SPMM',
        neg: 'Negative SPMM',
        neutral: 'Neutral',
        description:
            'SST anomaly off Peru and Chile (10–30°S, 90–75°W), a simple proxy for the South Pacific meridional ' +
            'mode forced by the SE Pacific anticyclone. Warm with weak SE trades.',
    },
    {
        id: 'cni',
        group: 'ocean',
        section: 'Pacific',
        short: 'California',
        name: 'California Niño (Baja California)',
        unit: '°C',
        key: 'cni',
        threshold: 0.5,
        levels: [1],
        pos: 'California Niño',
        neg: 'California Niña',
        neutral: 'Neutral',
        strengths: SIMPLE_STRENGTH(0.5, 1),
        description:
            'SST anomaly 20–30°N, 120–110°W off Baja California (Yuan & Yamagata 2014). Boreal-summer coastal mode; ' +
            'strong El Niños add coastal Kelvin waves and southerly winds.',
        map: { layer: 'coastal', boxes: [{ key: 'cni', box: [20, 30, 240, 250] }], label: [31, 245], above: true },
    },
    {
        id: 'chile',
        group: 'ocean',
        section: 'Pacific',
        short: 'Chile',
        name: 'Chile coastal Niño',
        unit: '°C',
        key: 'chile',
        threshold: 0.5,
        levels: [1],
        pos: 'Chile Niño',
        neg: 'Chile Niña',
        neutral: 'Neutral',
        strengths: SIMPLE_STRENGTH(0.5, 1),
        description:
            'SST anomaly 18–30°S, 75°W–coast off northern and central Chile: SE Pacific anticyclone weakening, ' +
            'ENSO coastal waves.',
        map: { layer: 'coastal', boxes: [{ key: 'chile', box: [-30, -18, 285, 290] }], label: [-31, 283], above: false },
    },
    // ------------------------------------------------------------------ atmosphere
    {
        id: 'ao',
        group: 'atmos',
        short: 'AO',
        name: 'Arctic Oscillation',
        unit: 'σ',
        tele: 'ao',
        threshold: 0.5,
        levels: [1, 2],
        pos: 'Positive AO',
        neg: 'Negative AO',
        neutral: 'Neutral',
        description:
            'Leading mode of 1000 hPa height north of 20°N (NOAA CPC). Negative AO: weaker polar vortex, cold air ' +
            'outbreaks into mid-latitudes.',
    },
    {
        id: 'nao',
        group: 'atmos',
        short: 'NAO',
        name: 'North Atlantic Oscillation',
        unit: 'σ',
        tele: 'nao',
        threshold: 0.5,
        levels: [1, 2],
        pos: 'Positive NAO',
        neg: 'Negative NAO',
        neutral: 'Neutral',
        description: 'Iceland–Azores pressure seesaw (500 hPa, NOAA CPC). Positive: stormy, mild N. Europe.',
    },
    {
        id: 'pna',
        group: 'atmos',
        short: 'PNA',
        name: 'Pacific–North American pattern',
        unit: 'σ',
        tele: 'pna',
        threshold: 0.5,
        levels: [1, 2],
        pos: 'Positive PNA',
        neg: 'Negative PNA',
        neutral: 'Neutral',
        description: 'North Pacific to North America wave train (500 hPa, NOAA CPC); partly ENSO forced.',
    },
    {
        id: 'sam',
        group: 'atmos',
        short: 'SAM',
        name: 'Southern Annular Mode (AAO)',
        unit: 'σ',
        tele: 'sam',
        threshold: 0.5,
        levels: [1, 2],
        pos: 'Positive SAM',
        neg: 'Negative SAM',
        neutral: 'Neutral',
        description: 'Leading mode of 700 hPa height south of 20°S (NOAA CPC AAO). El Niño favours negative SAM.',
    },
    {
        id: 'soi',
        group: 'atmos',
        short: 'SOI',
        name: 'Southern Oscillation Index',
        unit: 'σ',
        primaryOfficial: 'soi',
        officials: ['eqsoi'],
        threshold: 1,
        levels: [2],
        pos: 'La Niña-like (+)',
        neg: 'El Niño-like (−)',
        neutral: 'Neutral',
        description:
            'Standardized Tahiti minus Darwin sea-level pressure (NOAA CPC, monthly). Negative = weaker trades, ' +
            'El Niño-like. The equatorial SOI (eastern minus western equatorial Pacific pressure) is overlaid.',
    },
    {
        id: 'qbo',
        group: 'atmos',
        section: 'Stratosphere',
        short: 'QBO',
        name: 'Quasi-Biennial Oscillation · 50 hPa',
        unit: 'm/s',
        tele: 'u50eq',
        officials: ['qbo50', 'qbo30'],
        threshold: 2,
        levels: [10],
        pos: 'Westerly QBO',
        neg: 'Easterly QBO',
        neutral: 'Transition',
        description:
            'Zonal-mean equatorial (10°S–10°N) wind at 50 hPa from GEFS analyses / forecast; CPC monthly 50 and 30 ' +
            'hPa indices overlaid. Easterly QBO favours a weaker polar vortex (Holton–Tan) and a stronger winter MJO.',
    },
    {
        id: 'pv',
        group: 'atmos',
        section: 'Stratosphere',
        short: 'Vortex',
        name: 'Stratospheric polar vortex · 10 hPa 60°N',
        unit: 'm/s',
        tele: 'u10_60n',
        threshold: 0,
        levels: [],
        pos: 'Westerly vortex',
        neg: 'Reversed (SSW)',
        neutral: 'Neutral',
        description:
            'Zonal-mean zonal wind at 10 hPa, 60°N (GEFS; NASA MERRA-2 / GEOS-FP observed). A reversal to easterlies ' +
            'in winter is the standard definition of a major sudden stratospheric warming (Charlton & Polvani 2007), ' +
            'often followed by a negative AO / NAO for 30–60 days. The bar shows the share of members reversed.',
    },
    {
        id: 'qbop',
        group: 'atmos',
        section: 'Stratosphere',
        short: 'QBO profile',
        name: 'QBO height profile · 100–1 hPa',
        unit: 'm/s',
        heat: ['qboSing', 'qboGefs'],
        threshold: 2,
        levels: [10],
        pos: 'Westerly',
        neg: 'Easterly',
        neutral: 'Transition',
        description:
            'Time–height section of the equatorial zonal wind: monthly Singapore radiosondes 70–10 hPa (10 years) and ' +
            'GEFS zonal means 5°S–5°N, 100–1 hPa (analyses, then the 16-day ensemble mean). The QBO phases start near ' +
            '1 hPa and descend about 1 km per month. Card value: GEFS 30 hPa.',
    },
    {
        id: 'pv50',
        group: 'atmos',
        section: 'Stratosphere',
        short: 'Vortex 50',
        name: 'Lower-stratosphere vortex · 50 hPa 60°N',
        unit: 'm/s',
        tele: 'u50_60n',
        threshold: 0,
        levels: [],
        pos: 'Westerly',
        neg: 'Reversed',
        neutral: 'Neutral',
        description:
            'Zonal-mean zonal wind at 50 hPa, 60°N (GEFS; NASA observed and 1979–2026 range). A weakening that ' +
            'reaches down to 50 hPa is what couples a stratospheric warming to the surface.',
    },
    {
        id: 't10cap',
        group: 'atmos',
        section: 'Stratosphere',
        short: 'Polar cap T',
        name: 'Polar cap temperature · 10 hPa 60–90°N',
        unit: 'K',
        tele: 't10cap',
        absolute: true,
        threshold: 0,
        levels: [],
        pos: '',
        neg: '',
        neutral: '',
        description:
            'Area-mean temperature at 10 hPa north of 60°N (GEFS; NASA observed and 1979–2026 range). A rise of ' +
            '30–50 K in a few days marks a sudden stratospheric warming.',
    },
    {
        id: 'wave1',
        group: 'atmos',
        section: 'Stratosphere',
        short: 'Wave 1',
        name: 'Planetary wave 1 · 10 hPa height, 60°N',
        unit: 'm',
        tele: 'z10w1',
        absolute: true,
        threshold: 0,
        levels: [],
        pos: '',
        neg: '',
        neutral: '',
        description:
            'Amplitude of the zonal wave-1 component of 10 hPa geopotential height at 60°N (GEFS). Large wave 1 ' +
            'displaces the vortex off the pole (displacement events).',
    },
    {
        id: 'wave2',
        group: 'atmos',
        section: 'Stratosphere',
        short: 'Wave 2',
        name: 'Planetary wave 2 · 10 hPa height, 60°N',
        unit: 'm',
        tele: 'z10w2',
        absolute: true,
        threshold: 0,
        levels: [],
        pos: '',
        neg: '',
        neutral: '',
        description:
            'Amplitude of the zonal wave-2 component of 10 hPa geopotential height at 60°N (GEFS). Large wave 2 ' +
            'stretches and can split the vortex.',
    },
    {
        id: 'vt100',
        group: 'atmos',
        section: 'Stratosphere',
        short: 'Heat flux',
        name: 'Wave activity · 100 hPa heat flux, 45–75°N',
        unit: 'K m/s',
        tele: 'vt100',
        threshold: 0,
        levels: [],
        pos: '',
        neg: '',
        neutral: '',
        description:
            '45-day mean eddy heat flux [v*T*] at 100 hPa, 45–75°N: the upward flux of planetary-wave activity ' +
            'into the stratosphere (the vertical Eliassen–Palm flux). Sustained high values weaken the vortex ' +
            '(GEFS: analyses, then each member; NASA observed and 1979–2026 range).',
    },
    {
        id: 'aam',
        group: 'atmos',
        short: 'AAM',
        name: 'Atmospheric angular momentum',
        unit: '10²⁵ kg m² s⁻¹',
        tele: 'aam',
        threshold: 0.6,
        levels: [1.2, 2.4],
        pos: 'Positive AAM',
        neg: 'Negative AAM',
        neutral: 'Near normal',
        description:
            'Global relative AAM anomaly (westerly momentum of the whole atmosphere): GEFS 1000–10 hPa, anomaly vs ' +
            'NASA MERRA-2 1991–2020 after a GEFS − MERRA-2 offset fitted over 2025–26. NASA observed AAM overlaid. ' +
            'High AAM is El Niño-like (strong subtropical jets). Lines at ±1σ, ±2σ.',
    },
    {
        id: 'mjo',
        group: 'atmos',
        short: 'MJO',
        name: 'Madden–Julian Oscillation · amplitude',
        unit: '',
        mjo: true,
        threshold: 1,
        levels: [2],
        pos: 'Active MJO',
        neg: '',
        neutral: 'Weak MJO',
        description:
            'RMM amplitude from the MJO plugin (analysis + GEFS 31-member or ECMWF 50-member forecast). Above 1 the MJO is active; ' +
            'phase shown in the labels. Open the MJO plugin for the phase diagram.',
    },
];

/** No prototype, so ids from the page address such as 'constructor' find nothing */
export const MODE_BY_ID: Record<string, ModeDef> = Object.assign(Object.create(null), Object.fromEntries(MODES.map(m => [m.id, m])));

export type Phase = 'pos' | 'neg' | 'neutral';

export const phaseOf = (mode: ModeDef, v: Num): Phase =>
    v === null || !Number.isFinite(v) || (!mode.pos && !mode.neg)
        ? 'neutral'
        : mode.threshold === 0
          ? v >= 0
              ? 'pos'
              : 'neg'
          : v >= mode.threshold
            ? 'pos'
            : v <= -mode.threshold && mode.neg
              ? 'neg'
              : 'neutral';

export const phaseLabel = (mode: ModeDef, v: Num): string => {
    const p = phaseOf(mode, v);
    return p === 'pos' ? mode.pos : p === 'neg' ? mode.neg : mode.neutral;
};

export function strengthOf(mode: ModeDef, v: Num): string {
    if (v === null || phaseOf(mode, v) === 'neutral' || !mode.strengths) {
        return '';
    }
    const a = Math.abs(v);
    let out = '';
    for (const [t, word] of mode.strengths) {
        if (a >= t) {
            out = word;
        }
    }
    return out;
}

export const POS_COLOR = '#ff6b4a';
export const NEG_COLOR = '#4aa3ff';

/** Diverging colour (hex, Leaflet GL safe) for an anomaly; `full` gives the most saturated colour */
export function anomalyColor(v: Num, full: number): string {
    if (v === null || !Number.isFinite(v)) {
        return '#888888';
    }
    const t = Math.max(-1, Math.min(1, v / full));
    const [r, g, b] = t >= 0 ? [214, 47, 39] : [33, 102, 172];
    // square root: moderate anomalies are already clearly coloured
    const k = Math.sqrt(Math.abs(t));
    const mix = (c: number) => Math.round(245 + (c - 245) * k);
    const hex = (c: number) => mix(c).toString(16).padStart(2, '0');
    return `#${hex(r)}${hex(g)}${hex(b)}`;
}

export const fmt = (v: Num | undefined, nd = 2): string =>
    v === null || v === undefined || !Number.isFinite(v)
        ? '–'
        : `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(nd)}`;

/** like fmt, without the plus sign for absolute quantities (K, m) */
export const fmtMode = (m: ModeDef, v: Num | undefined, nd = 2): string => {
    const t = fmt(v, nd);
    return m.absolute ? t.replace(/^\+/, '') : t;
};

export const formatDay = (iso: string): string => {
    const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
    return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' });
};

export const formatMonth = (ym: string): string => {
    const d = new Date(`${ym.slice(0, 7)}-15T00:00:00Z`);
    return d.toLocaleDateString(undefined, { month: 'short', year: 'numeric', timeZone: 'UTC' });
};

/** ms timestamp of a YYYY-MM-DD (noon) or YYYY-MM (15th) label */
export const timeOf = (label: string): number =>
    label.length <= 7 ? Date.parse(`${label}-15T00:00:00Z`) : Date.parse(`${label.slice(0, 10)}T12:00:00Z`);

export const isoDay = (ts: number): string => new Date(ts).toISOString().slice(0, 10);

export const dayTimestamp = (iso: string): number => Date.parse(`${iso.slice(0, 10)}T12:00:00Z`);

export const ageText = (iso: string): string => {
    const h = (Date.now() - timeOf(iso.length > 10 ? iso.slice(0, 10) : iso)) / 3.6e6;
    return h < 36 ? 'today / yesterday' : `${Math.round(h / 24)} days ago`;
};

// ----------------------------------------------------------------------------------------
// Unified series for one mode
// ----------------------------------------------------------------------------------------

export interface Point {
    t: number;
    label: string;
    v: number;
}

export interface Line {
    name: string;
    points: Point[];
    color: string;
    dash?: string;
}

export interface Forecast {
    model: string;
    source: string;
    init: string;
    labels: string[];
    times: number[];
    members: Num[][];
    mean: Num[];
}

/** Daily series can omit initialization day or intermediate leads. */
export function forecastDay(fc: Forecast, index: number): number | null {
    const days = (dayTimestamp(fc.labels[index]) - dayTimestamp(fc.init)) / 86400000;
    return Number.isInteger(days) && days >= 0 ? days : null;
}

export interface ModeSeries {
    mode: ModeDef;
    freq: 'daily' | 'monthly';
    /** main observed record */
    obs: Point[];
    obsSource: string;
    /** finer daily records (OISST, CDAS) of the monthly SST modes */
    daily: Line[];
    /** official / comparison series */
    overlays: Line[];
    forecast: Forecast | null;
    models: { name: string; values: Num[] }[];
    latest: Point | null;
    /** last 7-day mean of the OISST daily record */
    latestWeek: Point | null;
    /** latest CDAS day */
    latestCdas: Point | null;
    /** MJO phase per label (MJO only) */
    mjoPhase?: Record<string, number>;
    /** heatmaps (Hovmöller / time-height) */
    heat?: HeatSpec[];
}

/** Mean of the latest analysed row of a heatmap over y in [y0, y1] */
function heatSummary(h: HeatSpec | undefined, y0: number, y1: number): Point | null {
    if (!h || !h.times.length) {
        return null;
    }
    let i = h.times.length - 1;
    if (h.forecastFrom) {
        const k = h.times.indexOf(h.forecastFrom);
        if (k > 0) {
            i = k - 1;
        }
    }
    const vals = h.ys
        .map((y, j) => (y >= y0 && y <= y1 ? h.values[i][j] : null))
        .filter((v): v is number => v !== null && Number.isFinite(v));
    if (!vals.length) {
        return null;
    }
    const label = h.times[i];
    return { t: timeOf(label), label, v: vals.reduce((a, b) => a + b, 0) / vals.length };
}

const HEAT_SUMMARY: Record<string, [string, number, number]> = {
    kelvin: ['kelvin', 180, 260],
    wwb: ['wwb', 130, 180],
    qbop: ['qboGefs', 30, 30],
};

const toPoints = (labels: string[], values: Num[]): Point[] =>
    labels
        .map((label, i) => ({ t: timeOf(label), label, v: values[i] as number }))
        .filter(p => p.v !== null && p.v !== undefined && Number.isFinite(p.v));

const OVERLAY_COLORS = ['#b9c4d0', '#c792ea', '#7fdbca', '#f78c6c'];

function officialLine(data: ModesData, key: string, i: number): Line | null {
    const o = data.official?.[key];
    if (o) {
        return { name: o.name, points: toPoints(o.months, o.values), color: OVERLAY_COLORS[i % OVERLAY_COLORS.length] };
    }
    if (key === 'icen' && data.monthly.series.icen) {
        return {
            name: 'ICEN (computed, ERSSTv6)',
            points: toPoints(data.monthly.months, data.monthly.series.icen),
            color: OVERLAY_COLORS[i % OVERLAY_COLORS.length],
        };
    }
    return null;
}

function weekMean(points: Point[]): Point | null {
    if (points.length < 4) {
        return null;
    }
    const last = points.slice(-7);
    return { t: last[last.length - 1].t, label: last[last.length - 1].label, v: last.reduce((a, p) => a + p.v, 0) / last.length };
}

export const MJO_PHASE = (x: number, y: number): number => (Math.floor(((Math.atan2(y, x) * 180) / Math.PI + 180) / 45) % 8) + 1;

/** Latest ENSO Longitude Index (degrees east) and its shift from the normal for the date */
export function eliNow(eli: EliData | null | undefined): { date: string; lon: number; shift: number } | null {
    const lon = eli?.latest.value ?? null;
    if (!eli || lon === null) {
        return null;
    }
    const { date } = eli.latest;
    // clim is on a leap calendar
    const day = Math.round((Date.parse(`2000-${date.slice(5, 10)}T00:00:00Z`) - Date.UTC(2000, 0, 1)) / 86400000);
    const normal = eli.clim[day] ?? null;
    return normal === null ? null : { date, lon, shift: lon - normal };
}

export function seriesFor(
    data: ModesData,
    mode: ModeDef,
    mjo: MjoData | null = null,
    mjoModel: MjoModelKey = 'gefs',
): ModeSeries {
    const overlays = (mode.officials || []).map((k, i) => officialLine(data, k, i)).filter((l): l is Line => !!l);
    const base = { mode, overlays, models: [] as ModeSeries['models'], latestWeek: null, latestCdas: null };

    if (mode.mjo) {
        if (!mjo) {
            return { ...base, freq: 'daily', obs: [], obsSource: '', daily: [], overlays: [], forecast: null, latest: null };
        }
        const selectedKey: MjoModelKey = mjo.forecasts?.[mjoModel] ? mjoModel : 'gefs';
        const fc = mjo.forecasts?.[selectedKey] || mjo.forecast;
        const fcModel = fc.model || (selectedKey === 'ecmwf' ? 'ECMWF ENS' : 'GEFS');
        const days = mjo.analysis.days;
        const obs = days.map(d => ({ t: timeOf(d.d), label: d.d, v: Math.hypot(d.x, d.y) }));
        const phase: Record<string, number> = {};
        days.forEach(d => (phase[d.d] = MJO_PHASE(d.x, d.y)));
        fc.dates.forEach((d, i) => (phase[d] = MJO_PHASE(fc.mean[i][0], fc.mean[i][1])));
        const last = obs.length ? obs[obs.length - 1].label : '';
        const keep = fc.dates.map((d, i) => (d > last ? i : -1)).filter(i => i >= 0);
        return {
            ...base,
            freq: 'daily',
            obs,
            obsSource: 'MJO plugin: RMM from CPC OLR + GEFS winds',
            daily: [],
            overlays: [],
            forecast: keep.length
                ? {
                      model: fcModel,
                      source: `MJO plugin, ${fcModel} ${fc.members.length} members`,
                      init: fc.init,
                      labels: keep.map(i => fc.dates[i]),
                      times: keep.map(i => timeOf(fc.dates[i])),
                      members: fc.members.map(m => keep.map(i => Math.hypot(m[i][0], m[i][1]))),
                      mean: keep.map(i => Math.hypot(fc.mean[i][0], fc.mean[i][1])),
                  }
                : null,
            latest: obs.length ? obs[obs.length - 1] : null,
            mjoPhase: phase,
        };
    }

    if (mode.view === 'eli') {
        const now = eliNow(data.eli);
        return {
            ...base,
            freq: 'daily',
            obs: [],
            obsSource: data.eli?.source || '',
            daily: [],
            overlays: [],
            forecast: null,
            // the shift from normal, so that phases and colours mean east / west
            latest: now ? { t: timeOf(now.date), label: now.date, v: now.shift } : null,
        };
    }

    if (mode.view === 'section') {
        const sm = data.section;
        return {
            ...base,
            freq: 'daily',
            obs: [],
            obsSource: 'NOAA CPC GODAS pentads; 20 °C isotherm normal from NOAA PSL GODAS 1991–2020',
            daily: [],
            overlays: [],
            forecast: null,
            latest: sm ? { t: timeOf(sm.date), label: sm.date, v: sm.max } : null,
        };
    }

    if (mode.heat) {
        const heat = mode.heat.map(k => data.hov?.[k]).filter((h): h is HeatSpec => !!h);
        const sum = HEAT_SUMMARY[mode.id];
        const latest = sum ? heatSummary(data.hov?.[sum[0]], sum[1], sum[2]) : null;
        return {
            ...base,
            freq: 'daily',
            obs: [],
            obsSource: heat.map(h => h.source).join('; '),
            daily: [],
            overlays: [],
            forecast: null,
            latest,
            heat,
        };
    }

    if (mode.tele) {
        const tele = data.tele[mode.tele];
        const obs = tele ? toPoints(tele.obs.dates, tele.obs.values) : [];
        const lines = [...overlays];
        if (tele?.reference?.dates.length) {
            lines.push({ name: tele.reference.name, points: toPoints(tele.reference.dates, tele.reference.values), color: '#ffd166' });
        }
        if (tele?.refForecast?.dates.length) {
            lines.push({
                name: tele.refForecast.name,
                points: toPoints(tele.refForecast.dates, tele.refForecast.values),
                color: '#ffd166',
                dash: '4 3',
            });
        }
        if (tele?.climBand?.dates.length) {
            const b = tele.climBand;
            lines.push({ name: 'Climatology mean (NASA)', points: toPoints(b.dates, b.mean), color: '#9aa3ad', dash: '2 3' });
            lines.push({ name: 'Climatology 10 %', points: toPoints(b.dates, b.p10), color: '#6b7480', dash: '1 3' });
            lines.push({ name: 'Climatology 90 %', points: toPoints(b.dates, b.p90), color: '#6b7480', dash: '1 3' });
        }
        if (tele?.climMonthly && obs.length) {
            // monthly climatology as a smooth dashed line over the plotted period
            const pts: Point[] = [];
            const t0 = obs[0].t;
            const t1 = timeOf(tele.forecast.dates[tele.forecast.dates.length - 1] || obs[obs.length - 1].label);
            for (let t = t0; t <= t1; t += 86400000) {
                const d = new Date(t);
                const m = d.getUTCMonth();
                const f = (d.getUTCDate() - 15) / 30;
                const a = tele.climMonthly[(m + 12 + (f < 0 ? -1 : 0)) % 12];
                const b = tele.climMonthly[(m + 12 + (f < 0 ? 0 : 1)) % 12];
                const w = f < 0 ? 1 + f : f;
                pts.push({ t, label: isoDay(t), v: a + (b - a) * w });
            }
            lines.push({ name: '1991–2020 mean', points: pts, color: '#9aa3ad', dash: '2 3' });
        }
        return {
            ...base,
            freq: 'daily',
            obs,
            obsSource: tele?.obs.source || '',
            daily: [],
            overlays: lines,
            forecast: tele
                ? {
                      model: tele.forecast.model,
                      source: tele.forecast.source,
                      init: tele.forecast.init,
                      labels: tele.forecast.dates,
                      times: tele.forecast.dates.map(timeOf),
                      members: tele.forecast.members,
                      mean: tele.forecast.mean,
                  }
                : null,
            latest: obs.length ? obs[obs.length - 1] : null,
        };
    }

    if (mode.primaryOfficial) {
        const o = data.official?.[mode.primaryOfficial];
        const obs = o ? toPoints(o.months, o.values) : [];
        return {
            ...base,
            freq: 'monthly',
            obs,
            obsSource: o ? `${o.name} (${o.source})` : '',
            daily: [],
            forecast: null,
            latest: obs.length ? obs[obs.length - 1] : null,
        };
    }

    const key = mode.key!;
    const m = data.monthly;
    const obs = toPoints(m.months, m.series[key] || []);
    const daily: Line[] = [];
    const oisst = data.daily?.oisst;
    const cdas = data.daily?.cdas;
    const oiPts = oisst?.series[key] ? toPoints(oisst.dates, oisst.series[key]) : [];
    const cdPts = cdas?.series[key] ? toPoints(cdas.dates, cdas.series[key]) : [];
    if (oiPts.length) {
        daily.push({ name: 'OISST daily', points: oiPts, color: '#9ad7ff' });
    }
    if (cdPts.length) {
        daily.push({ name: 'CDAS daily', points: cdPts, color: '#ffb3d9' });
    }
    const s = data.seasonal;
    return {
        ...base,
        freq: 'monthly',
        obs,
        obsSource: m.source,
        daily,
        forecast:
            s && s.members[key]
                ? {
                      model: s.model,
                      source: s.source,
                      init: s.init,
                      labels: s.months,
                      times: s.months.map(timeOf),
                      members: s.members[key],
                      mean: s.mean[key],
                  }
                : null,
        models: s
            ? Object.entries(s.models)
                  .filter(([name]) => name !== 'CFSv2')
                  .map(([name, v]) => ({ name, values: v[key] || [] }))
            : [],
        latest: obs.length ? obs[obs.length - 1] : null,
        latestWeek: weekMean(oiPts),
        latestCdas: cdPts.length ? cdPts[cdPts.length - 1] : null,
    };
}

/** The value shown on cards / map for a mode: freshest daily reading where there is one */
export function headline(s: ModeSeries): { v: Num; label: string; source: string } {
    if (s.latestWeek) {
        return { v: s.latestWeek.v, label: s.latestWeek.label, source: 'OISST 7-day' };
    }
    if (s.latest) {
        return {
            v: s.latest.v,
            label: s.latest.label,
            source: s.freq === 'monthly' ? (s.mode.primaryOfficial ? 'monthly' : 'ERSSTv6 month') : 'daily',
        };
    }
    return { v: null, label: '', source: '' };
}

/** Share of ensemble members in each phase at one forecast step */
export function memberShares(mode: ModeDef, members: Num[][], step: number): Record<Phase, number> {
    const out: Record<Phase, number> = { pos: 0, neg: 0, neutral: 0 };
    let n = 0;
    for (const m of members) {
        const v = m[step];
        if (v === null || !Number.isFinite(v)) {
            continue;
        }
        out[phaseOf(mode, v)]++;
        n++;
    }
    if (n) {
        out.pos /= n;
        out.neg /= n;
        out.neutral /= n;
    }
    return out;
}

export function quantile(values: number[], q: number): number {
    const v = [...values].sort((a, b) => a - b);
    if (!v.length) {
        return NaN;
    }
    const pos = (v.length - 1) * q;
    const lo = Math.floor(pos);
    const hi = Math.ceil(pos);
    return v[lo] + (v[hi] - v[lo]) * (pos - lo);
}

export function stepValues(members: Num[][], step: number): number[] {
    return members.map(m => m[step]).filter((v): v is number => v !== null && Number.isFinite(v));
}

// ----------------------------------------------------------------------------------------
// ENSO readings table
// ----------------------------------------------------------------------------------------

export interface Reading {
    v: Num;
    when: string;
}

const lastOf = (labels: string[] | undefined, values: Num[] | undefined): Reading => {
    if (!labels || !values) {
        return { v: null, when: '' };
    }
    for (let i = values.length - 1; i >= 0; i--) {
        const v = values[i];
        if (v !== null && v !== undefined && Number.isFinite(v)) {
            return { v, when: labels[i] };
        }
    }
    return { v: null, when: '' };
};

/** Latest value of each ENSO region from every source */
export function ensoReadings(data: ModesData) {
    const regions: [string, string][] = [
        ['nino12', 'Niño 1+2'],
        ['nino3', 'Niño 3'],
        ['nino34', 'Niño 3.4'],
        ['nino4', 'Niño 4'],
        ['rnino34', 'Rel. Niño 3.4'],
    ];
    const oi = data.daily?.oisst;
    const cd = data.daily?.cdas;
    const wk = data.weekly?.abs;
    const wkr = data.weekly?.rel;
    return regions.map(([key, name]) => {
        const week = (src: typeof oi): Reading => {
            if (!src?.series[key]) {
                return { v: null, when: '' };
            }
            const pts = toPoints(src.dates, src.series[key]);
            const w = weekMean(pts);
            return w ? { v: w.v, when: w.label } : { v: null, when: '' };
        };
        const relKey = key === 'rnino34' ? 'nino34' : null;
        return {
            key,
            name,
            oisst: week(oi),
            cdas: lastOf(cd?.dates, cd?.series[key]),
            cpcWeek: relKey ? lastOf(wkr?.dates, wkr?.series[relKey]) : lastOf(wk?.dates, wk?.series[key]),
            cpcMonth: relKey
                ? lastOf(data.official?.cpc_rel_nino34?.months, data.official?.cpc_rel_nino34?.values)
                : lastOf(data.official?.[`cpc_oi_${key}`]?.months, data.official?.[`cpc_oi_${key}`]?.values),
            ersst: lastOf(data.monthly.months, data.monthly.series[key]),
        };
    });
}

export function officialLatest(data: ModesData, key: string): Reading {
    if (key === 'icen') {
        return lastOf(data.monthly.months, data.monthly.series.icen);
    }
    const o = data.official?.[key];
    return lastOf(o?.months, o?.values);
}

// ----------------------------------------------------------------------------------------
// Loading
// ----------------------------------------------------------------------------------------

/** Addresses saved by earlier versions that no longer exist (repo renamed, dev ports moved) */
const STALE_DATA_URLS = [/github\.io\/ClimateModes\//i, /localhost:9999\/modes\.json/];

export function getDataUrl(): string {
    try {
        const saved = localStorage.getItem(DATA_URL_STORAGE_KEY);
        if (saved && STALE_DATA_URLS.some(re => re.test(saved))) {
            localStorage.removeItem(DATA_URL_STORAGE_KEY);
            return DEFAULT_DATA_URL;
        }
        return saved || DEFAULT_DATA_URL;
    } catch {
        return DEFAULT_DATA_URL;
    }
}

export function setDataUrl(url: string | null): void {
    try {
        if (url) {
            localStorage.setItem(DATA_URL_STORAGE_KEY, url);
        } else {
            localStorage.removeItem(DATA_URL_STORAGE_KEY);
        }
    } catch {
        /* storage not available */
    }
}

async function fetchJson(url: string, timeoutMs = 45000): Promise<unknown> {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
        // bust caches every 10 minutes; the pipeline runs every 6 hours
        const bust = Math.floor(Date.now() / 6e5);
        const res = await fetch(`${url}${url.includes('?') ? '&' : '?'}t=${bust}`, { signal: ctrl.signal });
        if (!res.ok) {
            throw new Error(`HTTP ${res.status}`);
        }
        return await res.json();
    } finally {
        clearTimeout(timer);
    }
}

/** Loads modes.json from the configured URL, falling back to the local dev server. */
let lastDataUrl = DEFAULT_DATA_URL;

/** section.json sits next to the modes.json that was loaded (falls back to the published copy) */
export async function loadSection(): Promise<SectionData> {
    const urls = [lastDataUrl.replace(/modes\.json(\?.*)?$/, 'section.json')];
    const def = DEFAULT_DATA_URL.replace(/modes\.json$/, 'section.json');
    if (!urls.includes(def)) {
        urls.push(def);
    }
    let last: unknown = null;
    for (const url of urls) {
        try {
            const s = (await fetchJson(url)) as SectionData;
            if (!s?.dates?.length || !s.anom) {
                throw new Error('unexpected data format');
            }
            return s;
        } catch (e) {
            last = e;
        }
    }
    throw last instanceof Error ? last : new Error('section.json not available');
}

export async function loadModesData(): Promise<{ data: ModesData; url: string }> {
    // the configured address, then the published default; the local dev server only when
    // the configured address is itself local
    const configured = getDataUrl();
    const urls = [configured];
    if (!urls.includes(DEFAULT_DATA_URL)) {
        urls.push(DEFAULT_DATA_URL);
    }
    if (configured.includes('localhost') && !urls.includes(DEV_DATA_URL)) {
        urls.push(DEV_DATA_URL);
    }
    const errors: string[] = [];
    for (const url of urls) {
        try {
            const data = (await fetchJson(url)) as ModesData;
            if (!data?.monthly?.series || !data?.tele) {
                throw new Error('unexpected data format');
            }
            if ((data.version || 1) < 2) {
                throw new Error('old data format (the data job has not finished publishing yet, try again in a few minutes)');
            }
            data.official = data.official || {};
            data.weekly = data.weekly || {};
            lastDataUrl = url;
            return { data, url };
        } catch (e) {
            const msg = (e as Error).name === 'AbortError' ? 'timed out' : (e as Error).message;
            errors.push(`${url}: ${msg}`);
        }
    }
    throw new Error(errors.join(' | ') || 'No data URL configured');
}

export async function loadMjoData(): Promise<MjoData | null> {
    try {
        return (await fetchJson(MJO_DATA_URL)) as MjoData;
    } catch {
        return null;
    }
}
