/**
 * Plain-language notes for each mode, in the style of the MJO plugin: what it did over the past
 * week / month, its recent history (how long it has been in its phase, record ranks), what the
 * ensemble expects, the physical reasons usually given for such behaviour (with literature
 * sources), and the latest expert commentary published by NOAA CPC / the Bureau of Meteorology.
 */
import {
    MODE_BY_ID,
    fmtMode,
    forecastDay,
    formatDay,
    formatMonth,
    memberShares,
    officialLatest,
    phaseLabel,
    phaseOf,
    quantile,
    stepValues,
    strengthOf,
} from './modes';

import type { ModeDef, ModeSeries, ModesData, MjoData, Num, Phase, Point } from './modes';

export interface Source {
    label: string;
    url: string;
}

export interface Reason {
    title: string;
    text: string;
    sources: Source[];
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

export interface ModeNotes {
    recent: string[];
    history: string[];
    forecast: string[];
    reasons: Reason[];
}

export interface NotesContext {
    data: ModesData;
    byId: Record<string, ModeSeries>;
    mjo: MjoData | null;
}

// ------------------------------------------------------------------ literature
const doi = (label: string, d: string): Source => ({
    label,
    url: `https://doi.org/${d.replace(/</g, '%3C').replace(/>/g, '%3E')}`,
});

const SRC = {
    bjerknes69: doi('Bjerknes 1969, Mon. Wea. Rev.', '10.1175/1520-0493(1969)097<0163:ATFTEP>2.3.CO;2'),
    mcphaden99: doi('McPhaden 1999, Science', '10.1126/science.283.5404.950'),
    jin97: doi('Jin 1997, J. Atmos. Sci.', '10.1175/1520-0469(1997)054<0811:AEORPF>2.0.CO;2'),
    meinen00: doi('Meinen & McPhaden 2000, J. Climate', '10.1175/1520-0442(2000)013<3551:OOWWVC>2.0.CO;2'),
    rasmusson82: doi('Rasmusson & Carpenter 1982, Mon. Wea. Rev.', '10.1175/1520-0493(1982)110<0354:VITSST>2.0.CO;2'),
    vanOld21: doi('van Oldenborgh et al. 2021, Environ. Res. Lett.', '10.1088/1748-9326/abe9ed'),
    takahashi11: doi('Takahashi et al. 2011, Geophys. Res. Lett.', '10.1029/2011GL047364'),
    harrison97: doi('Harrison & Vecchi 1997, J. Climate', '10.1175/1520-0442(1997)010<3131:WWEITT>2.0.CO;2'),
    trenberth97: doi('Trenberth 1997, BAMS', '10.1175/1520-0477(1997)078<2771:TDOENO>2.0.CO;2'),
    saji99: doi('Saji et al. 1999, Nature', '10.1038/43854'),
    klein99: doi('Klein et al. 1999, J. Climate', '10.1175/1520-0442(1999)012<0917:RSSTVD>2.0.CO;2'),
    xie09: doi('Xie et al. 2009, J. Climate', '10.1175/2008JCLI2544.1'),
    newman16: doi('Newman et al. 2016, J. Climate', '10.1175/JCLI-D-15-0508.1'),
    chiang04: doi('Chiang & Vimont 2004, J. Climate', '10.1175/JCLI4953.1'),
    enfield97: doi('Enfield & Mayer 1997, J. Geophys. Res.', '10.1029/96JC03296'),
    zebiak93: doi('Zebiak 1993, J. Climate', '10.1175/1520-0442(1993)006<1567:AIITEA>2.0.CO;2'),
    okumura06: doi('Okumura & Xie 2006, J. Climate', '10.1175/JCLI3928.1'),
    florenchie03: doi('Florenchie et al. 2003, Geophys. Res. Lett.', '10.1029/2003GL017172'),
    oettli16: doi('Oettli et al. 2016, Sci. Rep.', '10.1038/srep18782'),
    feng13: doi('Feng et al. 2013, Sci. Rep.', '10.1038/srep01277'),
    yuan14: doi('Yuan & Yamagata 2014, Sci. Rep.', '10.1038/srep04801'),
    enfieldAllen80: doi('Enfield & Allen 1980, J. Phys. Oceanogr.', '10.1175/1520-0485(1980)010<0557:OTSADO>2.0.CO;2'),
    behera01: doi('Behera & Yamagata 2001, Geophys. Res. Lett.', '10.1029/2000GL011451'),
    morioka11: doi('Morioka et al. 2011, J. Climate', '10.1175/2011JCLI4010.1'),
    trenberthShea06: doi('Trenberth & Shea 2006, Geophys. Res. Lett.', '10.1029/2006GL026894'),
    henley15: doi('Henley et al. 2015, Clim. Dyn.', '10.1007/s00382-015-2525-1'),
    diLorenzo08: doi('Di Lorenzo et al. 2008, Geophys. Res. Lett.', '10.1029/2007GL032838'),
    zhang14: doi('Zhang et al. 2014, J. Climate', '10.1175/JCLI-D-13-00082.1'),
    baldwin01: doi('Baldwin & Dunkerton 2001, Science', '10.1126/science.1063315'),
    ineson09: doi('Ineson & Scaife 2009, Nature Geosci.', '10.1038/ngeo381'),
    horel81: doi('Horel & Wallace 1981, Mon. Wea. Rev.', '10.1175/1520-0493(1981)109<0813:PSAPAW>2.0.CO;2'),
    lheureux06: doi("L'Heureux & Thompson 2006, J. Climate", '10.1175/JCLI3617.1'),
    baldwinQbo01: doi('Baldwin et al. 2001, Rev. Geophys.', '10.1029/1999RG000073'),
    holton80: doi('Holton & Tan 1980, J. Atmos. Sci.', '10.1175/1520-0469(1980)037<2200:TIOTEQ>2.0.CO;2'),
    charlton07: doi('Charlton & Polvani 2007, J. Climate', '10.1175/JCLI3996.1'),
    polvani04: doi('Polvani & Waugh 2004, J. Climate', '10.1175/1520-0442(2004)017<3548:UWAFAA>2.0.CO;2'),
    rosen84: doi('Rosen et al. 1984, Science', '10.1126/science.225.4660.411'),
    weickmann97: doi('Weickmann et al. 1997, J. Atmos. Sci.', '10.1175/1520-0469(1997)054<1445:TDOIAA>2.0.CO;2'),
    wh04: doi('Wheeler & Hendon 2004, Mon. Wea. Rev.', '10.1175/1520-0493(2004)132<1917:AARMMI>2.0.CO;2'),
} satisfies Record<string, Source>;

// ------------------------------------------------------------------ helpers
const DAY = 864e5;
const ORD = ['', 'highest', '2nd highest', '3rd highest', '4th highest', '5th highest'];
const ORD_LOW = ['', 'lowest', '2nd lowest', '3rd lowest', '4th lowest', '5th lowest'];

const nd = (m: ModeDef, v: number): number => (Math.abs(v) >= 10 ? 0 : m.id === 'pmm' ? 1 : 2);
const val = (m: ModeDef, v: Num): string => (v === null ? '–' : `${fmtMode(m, v, nd(m, v))}${m.unit && m.unit !== 'σ' ? ` ${m.unit}` : ''}`);
const delta = (m: ModeDef, d: number): string => `${Math.abs(d).toFixed(nd(m, d))}${m.unit && m.unit !== 'σ' ? ` ${m.unit}` : ''}`;
const when = (s: ModeSeries, label: string): string => (s.freq === 'monthly' || label.length === 7 ? formatMonth(label) : formatDay(label));
const monthName = (label: string): string =>
    new Date(`${label.slice(0, 7)}-15T00:00:00Z`).toLocaleDateString('en', { month: 'long', timeZone: 'UTC' });

function phaseWords(m: ModeDef, v: Num): string {
    const st = strengthOf(m, v);
    const lb = phaseLabel(m, v);
    return st ? `${lb} (${st})` : lb;
}

/** latest value of a mode's headline series, for conditions in other modes' reasons */
function latestOf(ctx: NotesContext, id: string): number | null {
    const s = ctx.byId[id];
    return s?.latestWeek?.v ?? s?.latest?.v ?? null;
}

function enso(ctx: NotesContext): number | null {
    return officialLatest(ctx.data, 'roni').v ?? latestOf(ctx, 'roni');
}

function consecutive(a: Point, b: Point, freq: ModeSeries['freq']): boolean {
    if (freq === 'daily') {
        return b.t - a.t === DAY;
    }
    const next = new Date(a.t);
    next.setUTCMonth(next.getUTCMonth() + 1);
    return next.getTime() === b.t;
}

function meanOver(points: Point[], t1: number, days: number): number | null {
    const sel = points.filter(p => p.t > t1 - days * DAY && p.t <= t1 + DAY / 2);
    return sel.length >= Math.min(3, days) ? sel.reduce((a, p) => a + p.v, 0) / sel.length : null;
}

function trendWord(d: number, m: ModeDef): string {
    const small = m.unit === 'K' || m.unit === 'm' || m.unit === 'm/s' ? 1 : m.unit === '°C' ? 0.1 : 0.15;
    if (Math.abs(d) < small) {
        return 'little changed';
    }
    return d > 0 ? 'up' : 'down';
}

// ------------------------------------------------------------------ recent behaviour
function recent(s: ModeSeries, ctx: NotesContext): string[] {
    const m = s.mode;
    const out: string[] = [];
    if (!s.latest) {
        return out;
    }
    const last = s.latest;

    if (s.heat) {
        out.push(`Latest analysed value ${val(m, last.v)} (${when(s, last.label)}): ${phaseWords(m, last.v)}.`);
        return out;
    }

    if (s.freq === 'daily') {
        const prev = s.obs.find(p => p.t === last.t - 7 * DAY);
        let line = `${m.short} ${val(m, last.v)} on ${formatDay(last.label)}: ${phaseWords(m, last.v)}`;
        if (prev) {
            const d = last.v - prev.v;
            line += `; ${trendWord(d, m)}${trendWord(d, m) === 'little changed' ? '' : ` ${delta(m, d)}`} from ${val(m, prev.v)} a week earlier`;
        }
        out.push(`${line}.`);
        const band = m.tele ? ctx.data.tele[m.tele]?.climBand : null;
        if (band) {
            const i = band.dates.indexOf(last.label.slice(5, 10)) >= 0 ? band.dates.indexOf(last.label.slice(5, 10)) : band.dates.indexOf(last.label);
            const mean = i >= 0 ? band.mean[i] : null;
            const p10 = i >= 0 ? band.p10[i] : null;
            const p90 = i >= 0 ? band.p90[i] : null;
            if (mean !== null && p10 !== null && p90 !== null) {
                const pos = last.v > p90 ? 'above the 90th percentile' : last.v < p10 ? 'below the 10th percentile' : 'inside the normal 10–90 % range';
                out.push(`That is ${delta(m, last.v - mean)} ${last.v >= mean ? 'above' : 'below'} the mean for the date (NASA MERRA-2, 1979 on), ${pos}.`);
            }
        }
        return out;
    }

    // monthly modes: the daily OISST record gives the past week
    const oisst = s.daily.find(l => /OISST/.test(l.name));
    if (oisst && oisst.points.length > 14) {
        const lp = oisst.points[oisst.points.length - 1];
        const now = meanOver(oisst.points, lp.t, 7);
        const before = meanOver(oisst.points, lp.t - 7 * DAY, 7);
        if (now !== null) {
            let line = `OISST 7-day mean to ${formatDay(lp.label)}: ${val(m, now)} (${phaseWords(m, now)})`;
            if (before !== null) {
                const d = now - before;
                line += `; ${trendWord(d, m) === 'little changed' ? 'little changed from' : `${d > 0 ? 'warmer' : 'cooler'} by ${delta(m, d)} than`} the week before`;
            }
            out.push(`${line}.`);
        }
    }
    const prev = s.obs.length > 1 ? s.obs[s.obs.length - 2] : null;
    let line = `${m.primaryOfficial ? 'Latest month' : 'ERSSTv6 month'} ${when(s, last.label)}: ${val(m, last.v)}, ${phaseWords(m, last.v)}`;
    if (prev) {
        const d = last.v - prev.v;
        line += `; ${trendWord(d, m)}${trendWord(d, m) === 'little changed' ? '' : ` ${delta(m, d)}`} from ${when(s, prev.label)}`;
    }
    out.push(`${line}.`);
    return out;
}

// ------------------------------------------------------------------ recent history
function history(s: ModeSeries, ctx: NotesContext): string[] {
    const m = s.mode;
    const out: string[] = [];
    const obs = s.obs;
    if (obs.length < 3 || s.heat) {
        return out;
    }
    const last = obs[obs.length - 1];
    const ph: Phase = phaseOf(m, last.v);

    // run length in the current phase
    let k = obs.length - 1;
    while (k > 0 && consecutive(obs[k - 1], obs[k], s.freq) && phaseOf(m, obs[k - 1].v) === ph) {
        k--;
    }
    const n = obs.length - k;
    const unit = s.freq === 'monthly' ? 'month' : 'day';
    const truncated = k === 0 || !consecutive(obs[k - 1], obs[k], s.freq);
    if (m.pos || m.neg) {
        const label = ph === 'pos' ? m.pos : ph === 'neg' ? m.neg : m.neutral;
        out.push(
            `${label} for ${truncated ? 'at least ' : ''}${n} consecutive ${unit}${n === 1 ? '' : 's'}` +
                (truncated || n < 2 ? '' : ` (since ${when(s, obs[k].label)})`) +
                '.',
        );
        if (ph !== 'neutral' && n >= 2) {
            const run = obs.slice(k);
            const peak = run.reduce((a, p) => (Math.abs(p.v) > Math.abs(a.v) ? p : a), run[0]);
            if (peak !== last) {
                out.push(`Peak so far: ${val(m, peak.v)} in ${when(s, peak.label)}.`);
            } else {
                out.push(`The latest ${unit} is the peak of this episode so far.`);
            }
        }
    }

    const rec = s.freq === 'monthly'
        ? m.primaryOfficial
            ? ctx.data.official?.[m.primaryOfficial]?.record
            : m.key
              ? ctx.data.monthly?.records?.[m.key]
              : undefined
        : undefined;
    if (rec && rec.latest === last.label) {
        const tag = `in the ${m.primaryOfficial ? 'official' : 'ERSSTv6'} record since ${rec.since}`;
        if (rec.hiMonth <= 5) {
            out.push(`${when(s, last.label)} is the ${ORD[rec.hiMonth]} ${monthName(last.label)} ${tag}${rec.hiAll <= 5 ? `, and the ${ORD[rec.hiAll]} of any month` : ''}.`);
        } else if (rec.loMonth <= 5) {
            out.push(`${when(s, last.label)} is the ${ORD_LOW[rec.loMonth]} ${monthName(last.label)} ${tag}${rec.loAll <= 5 ? `, and the ${ORD_LOW[rec.loAll]} of any month` : ''}.`);
        } else {
            const top = Math.min(rec.hiMonth, rec.loMonth);
            const pct = Math.round((100 * (top - 1)) / rec.nMonth);
            if (pct <= 15) {
                out.push(`Among the ${rec.hiMonth < rec.loMonth ? 'highest' : 'lowest'} ${pct || 1} % of ${monthName(last.label)}s ${tag}.`);
            }
        }
    }
    // previous episode of the same phase
    if (s.freq === 'monthly' && ph !== 'neutral' && !truncated) {
        let j = k - 1;
        while (j >= 0 && phaseOf(m, obs[j].v) !== ph) {
            j--;
        }
        if (j >= 0) {
            out.push(`Before this, the last ${ph === 'pos' ? m.pos : m.neg} month was ${when(s, obs[j].label)} (${val(m, obs[j].v)}).`);
        }
    }
    if (s.freq === 'daily' && !truncated && (m.pos || m.neg)) {
        const before = obs[k - 1];
        let j = k - 1;
        while (j > 0 && consecutive(obs[j - 1], obs[j], s.freq) && phaseOf(m, obs[j - 1].v) === phaseOf(m, before.v)) {
            j--;
        }
        const seg = obs.slice(j, k);
        const ext = seg.reduce((a, p) => (Math.abs(p.v) > Math.abs(a.v) ? p : a), seg[0]);
        out.push(
            `Before that: ${phaseLabel(m, before.v)} from ${formatDay(obs[j].label)} to ${formatDay(before.label)}` +
                (phaseOf(m, before.v) !== 'neutral' ? ` (extreme ${val(m, ext.v)} on ${formatDay(ext.label)})` : '') +
                '.',
        );
    }
    if (k === 0 && n >= 12 && ph !== 'neutral') {
        out.push(`(This file holds the last ${obs.length} ${unit}s, so the episode may be longer.)`);
    }
    if (s.freq === 'monthly' && obs.length >= 240 && !rec) {
        const first = obs[0].label.slice(0, 4);
        const mon = last.label.slice(5, 7);
        const same = obs.filter(p => p.label.slice(5, 7) === mon).map(p => p.v);
        const hiRank = same.filter(v => v > last.v).length + 1;
        const loRank = same.filter(v => v < last.v).length + 1;
        const allHi = obs.filter(p => p.v > last.v).length + 1;
        const allLo = obs.filter(p => p.v < last.v).length + 1;
        if (hiRank <= 5) {
            out.push(`${when(s, last.label)} is the ${ORD[hiRank]} ${monthName(last.label)} in this record (since ${first})${allHi <= 5 ? ` and the ${ORD[allHi]} of any month` : ''}.`);
        } else if (loRank <= 5) {
            out.push(`${when(s, last.label)} is the ${ORD_LOW[loRank]} ${monthName(last.label)} in this record (since ${first})${allLo <= 5 ? ` and the ${ORD_LOW[allLo]} of any month` : ''}.`);
        }
    } else if (s.freq === 'daily' && obs.length >= 60) {
        const tail = obs.filter(p => p.t > last.t - 90 * DAY);
        const hi = tail.reduce((a, p) => (p.v > a.v ? p : a), tail[0]);
        const lo = tail.reduce((a, p) => (p.v < a.v ? p : a), tail[0]);
        out.push(`Range across ${tail.length} observations in the last 90 days: ${val(m, lo.v)} (${formatDay(lo.label)}) to ${val(m, hi.v)} (${formatDay(hi.label)}).`);
    }
    return out;
}

// ------------------------------------------------------------------ forecast
function forecast(s: ModeSeries): string[] {
    const m = s.mode;
    const fc = s.forecast;
    const out: string[] = [];
    if (!fc || fc.mean.length < 2) {
        return out;
    }
    const lbl = (i: number) => {
        if (s.freq === 'monthly') {
            return formatMonth(fc.labels[i]);
        }
        const day = forecastDay(fc, i);
        const date = formatDay(fc.labels[i]);
        return day === null ? date : `day +${day} (${date})`;
    };
    const mean = fc.mean.map(v => (v === null ? NaN : v));
    const valid = mean.map((v, i) => [v, i] as [number, number]).filter(([v]) => Number.isFinite(v));
    if (valid.length < 2) {
        return out;
    }
    const [first, iFirst] = valid[0];
    const start = s.latest?.v ?? first;
    const [vMax, iMax] = valid.reduce((a, b) => (b[0] > a[0] ? b : a));
    const [vMin, iMin] = valid.reduce((a, b) => (b[0] < a[0] ? b : a));
    const [vEnd, iEnd] = valid[valid.length - 1];
    const sign = phaseOf(m, start) === 'neg' || (phaseOf(m, start) === 'neutral' && vEnd < start) ? -1 : 1;
    const [vPk, iPk] = sign > 0 ? [vMax, iMax] : [vMin, iMin];
    const name = `${fc.model} ensemble mean`;
    if (iPk > iFirst && iPk < iEnd && Math.abs(vPk - start) > 0.05 * Math.max(1, Math.abs(start))) {
        out.push(`${name} ${sign > 0 ? 'peaks' : 'bottoms out'} at ${val(m, vPk)} in ${lbl(iPk)}, then ${val(m, vEnd)} by ${lbl(iEnd)}.`);
    } else {
        const d = vEnd - first;
        out.push(
            `${name}: ${trendWord(d, m) === 'little changed' ? 'little change' : d > 0 ? 'rising' : 'falling'} from ${val(m, first)} in ${lbl(iFirst)} to ${val(m, vEnd)} by ${lbl(iEnd)}.`,
        );
    }
    const ph = phaseOf(m, start);
    if (ph !== 'neutral' && m.threshold > 0) {
        const cross = valid.find(([v]) => phaseOf(m, v) !== ph);
        if (cross) {
            out.push(`The mean leaves the ${ph === 'pos' ? m.pos : m.neg} range in ${lbl(cross[1])}.`);
        } else {
            out.push(`The mean stays ${ph === 'pos' ? m.pos : m.neg} through ${lbl(iEnd)}.`);
        }
    }
    if (fc.members.length > 2 && (m.pos || m.neg)) {
        const target = s.freq === 'monthly' ? 3 : 7;
        const lead = (i: number) => s.freq === 'monthly' ? i : forecastDay(fc, i) ?? i;
        const [, k] = valid.reduce((a, b) => Math.abs(lead(a[1]) - target) <= Math.abs(lead(b[1]) - target) ? a : b);
        const sh = memberShares(m, fc.members, k);
        const vals = stepValues(fc.members, k);
        const parts = [
            m.pos ? `${Math.round(sh.pos * 100)} % ${m.pos}` : '',
            m.neg ? `${Math.round(sh.neg * 100)} % ${m.neg}` : '',
            m.threshold > 0 ? `${Math.round(sh.neutral * 100)} % ${m.neutral}` : '',
        ].filter(Boolean);
        if (vals.length) {
            out.push(
                `At ${lbl(k)}: ${parts.join(', ')} of ${vals.length} valid members; 10–90 % range ${val(m, quantile(vals, 0.1))} to ${val(m, quantile(vals, 0.9))}.`,
            );
        }
    }
    if (s.freq === 'monthly' && s.models.length) {
        const k = Math.min(3, iEnd);
        const vs = s.models.map(md => md.values[k]).filter((v): v is number => v !== null && Number.isFinite(v));
        if (vs.length >= 2) {
            out.push(`Other NMME models (${vs.length}) range from ${val(m, Math.min(...vs))} to ${val(m, Math.max(...vs))} in ${lbl(k)}.`);
        }
    }
    if (s.freq === 'daily') {
        out.push('Days beyond ~10 have little skill; read them as tendencies.');
    }
    return out;
}

// ------------------------------------------------------------------ physical reasons
type ReasonFn = (s: ModeSeries, ctx: NotesContext) => Reason[];

const month = (ctx: NotesContext): number => new Date(ctx.data.generated).getUTCMonth() + 1;

function ensoReasons(s: ModeSeries, ctx: NotesContext): Reason[] {
    const r: Reason[] = [];
    const e = enso(ctx);
    const wwv = officialLatest(ctx.data, 'wwv');
    const kel = latestOf(ctx, 'kelvin');
    const wwb = latestOf(ctx, 'wwb');
    if (e !== null && Math.abs(e) >= 0.5) {
        r.push({
            title: 'Bjerknes feedback',
            text:
                `${e > 0 ? 'Warm' : 'Cool'} water in the east ${e > 0 ? 'weakens' : 'strengthens'} the trade winds, which ` +
                `${e > 0 ? 'deepens' : 'shoals'} the eastern thermocline and ${e > 0 ? 'warms' : 'cools'} the surface further: ` +
                'the coupled growth that sustains ENSO events.',
            sources: [SRC.bjerknes69],
        });
    }
    if (wwb !== null || kel !== null) {
        const parts = [];
        if (wwb !== null) {
            parts.push(`850 hPa zonal wind anomaly over 130°E–180° ${wwb > 0 ? '+' : ''}${wwb.toFixed(1)} m/s (${wwb > 0 ? 'westerly' : 'easterly'})`);
        }
        if (kel !== null) {
            parts.push(`0–300 m temperature anomaly at 180°–100°W ${kel > 0 ? '+' : ''}${kel.toFixed(1)} °C`);
        }
        r.push({
            title: 'Wind bursts and Kelvin waves',
            text:
                `Now: ${parts.join('; ')}. Westerly wind bursts in the west Pacific launch downwelling Kelvin waves that ` +
                'carry warm water east in 2–3 months; easterly surges do the opposite.',
            sources: [SRC.harrison97, SRC.mcphaden99],
        });
    }
    if (wwv.v !== null) {
        const o = ctx.data.official?.wwv;
        const prev = o ? o.values.filter((v): v is number => v !== null).slice(-4, -3)[0] : undefined;
        const falling = prev !== undefined && wwv.v < prev;
        r.push({
            title: 'Recharge and discharge',
            text:
                `Warm water volume is ${wwv.v >= 0 ? '+' : ''}${wwv.v.toFixed(2)}×10¹⁴ m³ (${wwv.when ? formatMonth(wwv.when) : 'latest'})` +
                `${prev !== undefined ? `, ${falling ? 'down' : 'up'} from three months earlier` : ''}. ` +
                (e !== null && e > 0.5 && falling
                    ? 'El Niño drains heat from the equatorial band; a falling WWV is the usual sign that the event has matured and will decay.'
                    : 'A recharged (positive) equatorial heat content tends to precede El Niño, a discharged one La Niña.'),
            sources: [SRC.jin97, SRC.meinen00],
        });
    }
    const mo = month(ctx);
    if (e !== null && Math.abs(e) >= 0.5 && (mo >= 10 || mo <= 2)) {
        r.push({
            title: 'Seasonal phase locking',
            text: 'ENSO events usually peak in November–January and decay during the Northern Hemisphere spring, when coupling is weakest.',
            sources: [SRC.rasmusson82],
        });
    }
    if (s.mode.id === 'roni' || s.mode.id === 'nino34') {
        r.push({
            title: 'Relative index',
            text:
                'RONI subtracts the tropical-mean SST anomaly, so the record warmth of the whole tropics does not count as El Niño. ' +
                'This is why RONI reads lower than the traditional ONI.',
            sources: [SRC.vanOld21],
        });
    }
    if (s.mode.id === 'nino12' || s.mode.id === 'nino3') {
        r.push({
            title: 'Eastern-Pacific (coastal) regime',
            text:
                'Extreme warmth in Niño 1+2 / 3 marks the eastern-Pacific type of El Niño, fed by a deep thermocline off South America; ' +
                'it can run ahead of, and far above, Niño 3.4.',
            sources: [SRC.takahashi11],
        });
    }
    return r;
}

function dynReasons(s: ModeSeries, ctx: NotesContext): Reason[] {
    return ensoReasons(s, ctx).filter(r => r.title !== 'Relative index' && r.title !== 'Eastern-Pacific (coastal) regime');
}

const REASONS: Record<string, ReasonFn> = {
    roni: ensoReasons,
    nino34: ensoReasons,
    nino3: ensoReasons,
    nino4: ensoReasons,
    nino12: ensoReasons,
    wwv: dynReasons,
    hc: dynReasons,
    kelvin: dynReasons,
    wwb: dynReasons,
    soi: (s, ctx) => [
        {
            title: 'Atmospheric half of ENSO',
            text:
                `The SOI is the Tahiti–Darwin pressure difference; negative values (lower pressure in the east) go with El Niño. ` +
                `Current RONI ${fmtMode(MODE_BY_ID.roni, enso(ctx))} °C.`,
            sources: [SRC.trenberth97],
        },
    ],
    iod: (s, ctx) => {
        const r: Reason[] = [];
        const e = enso(ctx);
        r.push({
            title: 'Link with ENSO',
            text:
                'El Niño shifts the Walker circulation east, favouring easterlies and cool water off Sumatra (positive IOD); La Niña favours negative events.' +
                (e !== null ? ` Current RONI ${fmtMode(MODE_BY_ID.roni, e)} °C.` : ''),
            sources: [SRC.saji99],
        });
        const mo = month(ctx);
        if (mo === 12 || mo <= 2 || mo === 11) {
            r.push({
                title: 'Seasonal demise',
                text: 'IOD events peak in September–November and usually end by December–January, when the monsoon winds reverse off Sumatra.',
                sources: [SRC.saji99],
            });
        }
        return r;
    },
    iobm: (s, ctx) => [
        {
            title: 'Indian Ocean capacitor',
            text:
                'The tropical Indian Ocean warms basin-wide about a season after El Niño peaks (and cools after La Niña), through cloud and wind changes; ' +
                'that warmth can persist into the following summer.' +
                ((enso(ctx) ?? 0) > 1 ? ' With a strong El Niño under way, basin warming is expected to continue or grow.' : ''),
            sources: [SRC.klein99, SRC.xie09],
        },
    ],
    nni: (s, ctx) => [
        {
            title: 'Leeuwin Current',
            text:
                'Ningaloo Niños off Western Australia are favoured by La Niña, which strengthens the warm Leeuwin Current; El Niño tends to suppress them.' +
                ((enso(ctx) ?? 0) > 1 ? ' Current El Niño conditions work against warming there.' : ''),
            sources: [SRC.feng13],
        },
    ],
    siod: () => [
        {
            title: 'Subtropical high',
            text: 'The subtropical dipole grows when the Mascarene High shifts, changing evaporation and mixed-layer depth; it peaks in austral late summer.',
            sources: [SRC.behera01],
        },
    ],
    sasd: () => [
        {
            title: 'South Atlantic high',
            text: 'Like its Indian Ocean twin, the South Atlantic dipole is driven by shifts of the subtropical high and peaks in austral summer.',
            sources: [SRC.morioka11],
        },
    ],
    atl: (s, ctx) => {
        const r: Reason[] = [
            {
                title: 'Atlantic Bjerknes feedback',
                text: 'Weaker equatorial trades deepen the eastern Atlantic thermocline and warm the cold tongue; Atlantic Niños usually peak in June–August.',
                sources: [SRC.zebiak93],
            },
        ];
        const mo = month(ctx);
        if (mo >= 10 || mo <= 1) {
            r.push({
                title: 'Boreal-winter Atlantic Niño',
                text: 'A second, weaker warming season exists in November–January, often linked to wind anomalies along the equator in autumn.',
                sources: [SRC.okumura06],
            });
        }
        return r;
    },
    amm: (s, ctx) => [
        {
            title: 'Remote ENSO forcing',
            text:
                'El Niño weakens the North Atlantic trades in boreal winter and spring, warming the tropical North Atlantic (positive AMM) a few months later; ' +
                'wind–evaporation–SST feedback then sustains the meridional gradient.' +
                ((enso(ctx) ?? 0) > 1 ? ' With a strong El Niño, a positive AMM in spring is the usual outcome.' : ''),
            sources: [SRC.enfield97, SRC.chiang04],
        },
    ],
    aba: () => [
        {
            title: 'Equatorial Kelvin waves',
            text: 'Benguela Niños are mostly forced remotely: wind changes on the western equatorial Atlantic send Kelvin waves east and south along Africa.',
            sources: [SRC.florenchie03],
        },
    ],
    dni: () => [
        {
            title: 'Local wind feedback',
            text: 'Dakar Niños grow from a weakened local northerly (Canary) wind and its feedback with SST off Senegal; they peak in boreal spring.',
            sources: [SRC.oettli16],
        },
    ],
    cni: (s, ctx) => [
        {
            title: 'Coastal Kelvin waves and local winds',
            text:
                'Warm anomalies off Baja California and California grow from weaker coastal winds and from coastal-trapped Kelvin waves of equatorial origin, which reach this coast during strong El Niños.' +
                ((enso(ctx) ?? 0) > 1 ? ' Both are active now.' : ''),
            sources: [SRC.yuan14, SRC.enfieldAllen80],
        },
    ],
    chile: (s, ctx) => [
        {
            title: 'Coastal Kelvin waves',
            text:
                'Coastal-trapped Kelvin waves from the equator travel poleward along Peru and Chile, deepening the thermocline and weakening upwelling during El Niño.' +
                ((enso(ctx) ?? 0) > 1 ? ' The current El Niño supplies them.' : ''),
            sources: [SRC.enfieldAllen80],
        },
    ],
    amo: () => [
        {
            title: 'Definition',
            text: 'This AMO subtracts the 60°S–60°N mean SST from the North Atlantic, so it shows the basin relative to global warming rather than the warming itself.',
            sources: [SRC.trenberthShea06],
        },
    ],
    pdo: (s, ctx) => {
        const e = enso(ctx);
        const v = s.latest?.v ?? null;
        return [
            {
                title: 'Driven by ENSO and the Aleutian Low',
                text:
                    'The PDO integrates ENSO teleconnections (through the Aleutian Low), ocean memory and Kuroshio–Oyashio changes. ' +
                    (e !== null && e > 1 && v !== null && v < 0
                        ? 'El Niño usually pushes it toward positive; a negative PDO during a strong El Niño shows how persistent the North Pacific pattern has been since 2020.'
                        : 'El Niño tends to push it positive, La Niña negative.'),
                sources: [SRC.newman16],
            },
        ];
    },
    ipo: () => [
        {
            title: 'Decadal Pacific pattern',
            text: 'The tripole index compares the central equatorial Pacific with the north-west and south-west Pacific; it changes phase over decades and modulates ENSO.',
            sources: [SRC.henley15],
        },
    ],
    npgo: () => [
        {
            title: 'North Pacific Oscillation',
            text: 'The NPGO tracks the second mode of North Pacific sea-surface height, forced by the North Pacific Oscillation; it drives upwelling and nutrient changes along the US west coast.',
            sources: [SRC.diLorenzo08],
        },
    ],
    pmm: (s, ctx) => {
        const e = enso(ctx);
        return [
            {
                title: 'ENSO removed by definition',
                text:
                    'The Chiang–Vimont PMM first subtracts the SST pattern that accompanies ENSO. ' +
                    (e !== null && Math.abs(e) > 1
                        ? `With RONI at ${fmtMode(MODE_BY_ID.roni, e)} °C, the index can be ${e > 0 ? 'negative' : 'positive'} even while the north-east Pacific is warm, because ENSO "should" warm it even more.`
                        : 'It measures the wind–evaporation–SST feedback in the north-east subtropical Pacific that often precedes ENSO.'),
                sources: [SRC.chiang04],
            },
        ];
    },
    spmm: () => [
        {
            title: 'South Pacific trigger',
            text: 'The southern counterpart of the PMM: SST and trade-wind anomalies off South America that can propagate toward the equator and seed ENSO events.',
            sources: [SRC.zhang14],
        },
    ],
    ao: (s, ctx) => strat(ctx, 'AO'),
    nao: (s, ctx) => {
        const r = strat(ctx, 'NAO');
        if ((enso(ctx) ?? 0) > 1) {
            r.push({
                title: 'El Niño winters',
                text: 'Strong El Niños tend to favour a negative NAO in late winter (January–March), partly through the stratosphere.',
                sources: [SRC.ineson09],
            });
        }
        return r;
    },
    pna: (s, ctx) => [
        {
            title: 'Tropical heating',
            text:
                'Enhanced convection in the central Pacific during El Niño excites a wave train that deepens the Aleutian Low: a positive PNA.' +
                ((enso(ctx) ?? 0) > 1 ? ' The current El Niño favours positive values.' : ''),
            sources: [SRC.horel81],
        },
    ],
    sam: (s, ctx) => [
        {
            title: 'ENSO and the ozone hole',
            text:
                'El Niño tends to push the SAM negative in austral spring and summer; the springtime ozone hole and a strong Antarctic vortex push it positive.' +
                ((enso(ctx) ?? 0) > 1 ? ' The current El Niño favours negative values.' : ''),
            sources: [SRC.lheureux06],
        },
    ],
    qbo: () => qboReasons(),
    qbop: () => qboReasons(),
    pv: (s, ctx) => vortexReasons(ctx),
    pv50: (s, ctx) => vortexReasons(ctx),
    t10cap: (s, ctx) => vortexReasons(ctx),
    wave1: (s, ctx) => vortexReasons(ctx),
    wave2: (s, ctx) => vortexReasons(ctx),
    vt100: (s, ctx) => vortexReasons(ctx),
    aam: (s, ctx) => [
        {
            title: 'ENSO and the MJO',
            text:
                'Stronger subtropical westerlies during El Niño raise relative AAM (and lengthen the day slightly); the MJO and mountain torques add 30–60-day swings.' +
                ((enso(ctx) ?? 0) > 1 ? ' High AAM now is consistent with the El Niño.' : ''),
            sources: [SRC.rosen84, SRC.weickmann97],
        },
    ],
    mjo: () => [
        {
            title: 'RMM index',
            text: 'Amplitude above 1 means an active MJO; the phase (1–8) gives where its convection is. See the MJO plugin for the full phase diagram and notes.',
            sources: [SRC.wh04],
        },
    ],
};

function strat(ctx: NotesContext, name: string): Reason[] {
    const pv = latestOf(ctx, 'pv');
    const band = ctx.data.tele.u10_60n?.climBand;
    const last = ctx.byId.pv?.latest;
    let text = `A strong stratospheric polar vortex tends to be followed by a positive ${name} for weeks; a weak or broken vortex by a negative ${name}.`;
    if (pv !== null && band && last) {
        const i = band.dates.indexOf(last.label.slice(5, 10)) >= 0 ? band.dates.indexOf(last.label.slice(5, 10)) : band.dates.indexOf(last.label);
        const mean = i >= 0 ? band.mean[i] : null;
        if (mean !== null) {
            text += ` The 10 hPa vortex is ${pv.toFixed(0)} m/s now, ${pv > mean + 5 ? 'stronger than' : pv < mean - 5 ? 'weaker than' : 'near'} normal (${mean.toFixed(0)} m/s).`;
        }
    }
    return [{ title: 'Stratosphere coupling', text, sources: [SRC.baldwin01] }];
}

function qboReasons(): Reason[] {
    return [
        {
            title: 'Descending wind regimes',
            text: 'QBO easterly and westerly regimes form near 1–5 hPa and descend about 1 km per month, so a full cycle takes about 28 months.',
            sources: [SRC.baldwinQbo01],
        },
        {
            title: 'Effect on the polar vortex',
            text: 'An easterly QBO at 40–50 hPa tends to weaken the northern winter polar vortex (Holton–Tan effect); a westerly QBO tends to strengthen it.',
            sources: [SRC.holton80],
        },
    ];
}

function vortexReasons(ctx: NotesContext): Reason[] {
    const vt = latestOf(ctx, 'vt100');
    const band = ctx.data.tele.vt100?.climBand;
    const last = ctx.byId.vt100?.latest;
    let flux = 'Strong upward wave activity (a high 100 hPa heat flux, large wave 1 / 2 at 10 hPa) decelerates the vortex; weak wave driving lets it strengthen.';
    if (vt !== null && band && last) {
        const i = band.dates.indexOf(last.label.slice(5, 10)) >= 0 ? band.dates.indexOf(last.label.slice(5, 10)) : band.dates.indexOf(last.label);
        const mean = i >= 0 ? band.mean[i] : null;
        if (mean !== null) {
            flux += ` The 45-day heat flux is ${vt.toFixed(1)} K m/s, ${vt > mean * 1.2 ? 'above' : vt < mean * 0.8 ? 'below' : 'near'} normal (${mean.toFixed(1)}).`;
        }
    }
    const q = latestOf(ctx, 'qbo');
    return [
        { title: 'Wave driving', text: flux, sources: [SRC.polvani04] },
        {
            title: 'Sudden warmings',
            text:
                'A major sudden stratospheric warming is declared when the 10 hPa, 60°N zonal-mean wind reverses to easterly in winter; polar-cap temperature can rise 30–50 K in days.' +
                (q !== null ? ` The QBO at 50 hPa is ${q > 0 ? 'westerly' : 'easterly'} (${q.toFixed(1)} m/s), which ${q > 0 ? 'tends to favour a stronger' : 'tends to favour a weaker'} vortex.` : ''),
            sources: [SRC.charlton07, SRC.holton80],
        },
    ];
}

// ------------------------------------------------------------------ public API
export function analyseMode(s: ModeSeries, ctx: NotesContext): ModeNotes {
    const fn = REASONS[s.mode.id];
    let reasons: Reason[] = [];
    try {
        reasons = fn ? fn(s, ctx) : [];
    } catch {
        reasons = [];
    }
    return { recent: recent(s, ctx), history: history(s, ctx), forecast: forecast(s), reasons };
}

/** Commentary tags of a mode (the ENSO card also shows the general ENSO commentary) */
const NOTE_TAGS: Record<string, string[]> = {
    roni: ['enso', 'roni', 'nino34'],
    nino34: ['nino34'],
    hc: ['kelvin', 'wwv'],
    qbop: ['qbo'],
};

export function expertNotesFor(modeId: string, ctx: NotesContext): ExpertNote[] {
    const tags = NOTE_TAGS[modeId] || [modeId];
    const items = ((ctx.data as ModesData & { notes?: ExpertNote[] }).notes || []).filter(n => n.modes.some(t => tags.includes(t)));
    const mjoNote = mjoCommentary(modeId, ctx);
    if (mjoNote) {
        items.push(mjoNote);
    }
    // newest first, CPC before BoM on the same day
    return items.sort((a, b) => (b.issued || '').localeCompare(a.issued || ''));
}

function mjoCommentary(modeId: string, ctx: NotesContext): ExpertNote | null {
    const c = (ctx.mjo as (MjoData & { commentary?: { source: string; url: string; issued: string | null; paragraphs: string[] } }) | null)?.commentary;
    if (modeId !== 'mjo' || !c || !c.paragraphs?.length) {
        return null;
    }
    return {
        id: 'cpc-gth-mjo',
        source: 'NOAA CPC',
        title: 'Global Tropics Hazards Outlook',
        url: c.url,
        issued: c.issued,
        cadenceDays: 7,
        license: 'U.S. government work, public domain',
        modes: ['mjo'],
        paragraphs: c.paragraphs,
    };
}

/** True when a commentary is older than about 1.6 × its usual cadence */
export function isStale(n: ExpertNote, now = Date.now()): boolean {
    return !!n.issued && now - Date.parse(n.issued) > n.cadenceDays * 1.6 * DAY;
}
