/**
 * Draws the regional SST modes on Windy's main map: each mode's box(es) filled with the
 * SST anomaly, plus a clickable label with the index value and its phase.
 *
 * Leaflet GL (Windy's map) vector layers support neither tooltips nor reliable hover, so
 * all interaction goes through HTML (DivIcon) labels; colours are hex (Leaflet GL safe).
 */
import { map } from '@windy/map';

import { MODES, anomalyColor, fmt, formatDay, formatMonth, memberShares, phaseLabel, phaseOf, strengthOf } from './modes';

import type { MapLayerId, ModeDef, ModesData, Num, Phase } from './modes';

/** Draw everything at these longitude offsets so wrapped world copies show it too */
const WORLD_COPIES = [-360, 0, 360];

/** SST anomaly giving the most saturated fill */
const FULL_SCALE = 3;

const PHASE_COLORS: Record<Phase, string> = { pos: '#ff6b4a', neg: '#4aa3ff', neutral: '#d0d6de' };

export type MapSource = 'week' | 'cdas' | 'month' | 'forecast';

export const MAP_SOURCES: { id: MapSource; label: string }[] = [
    { id: 'week', label: 'OISST · last 7 days' },
    { id: 'cdas', label: 'CDAS · latest day' },
    { id: 'month', label: 'ERSSTv6 · latest month' },
    { id: 'forecast', label: 'CFSv2 · forecast month' },
];

export interface MapRenderOptions {
    visible: boolean;
    layers: Record<MapLayerId, boolean>;
    selected: string | null;
    source: MapSource;
    /** forecast step (CFSv2 lead) when source = 'forecast' */
    step: number;
}

const rect = (s: number, n: number, w: number, e: number): L.LatLngExpression[][] => [
    [
        [s, w],
        [n, w],
        [n, e],
        [s, e],
    ],
];

const lastValid = (labels: string[], arr: Num[] | undefined, n = 1): { v: Num; when: string } => {
    if (!arr) {
        return { v: null, when: '' };
    }
    const vals: number[] = [];
    let when = '';
    for (let i = arr.length - 1; i >= 0 && vals.length < n; i--) {
        const v = arr[i];
        if (v !== null && Number.isFinite(v)) {
            vals.push(v);
            when = when || labels[i];
        }
    }
    return { v: vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null, when };
};

/** Value of one series key from the chosen source, and a description of when it is from */
export function mapValue(data: ModesData, key: string, source: MapSource, step: number): { v: Num; when: string } {
    if (source === 'week' && data.daily?.oisst) {
        const d = data.daily.oisst;
        const r = lastValid(d.dates, d.series[key], 7);
        return { v: r.v, when: r.when ? `OISST 7-day mean to ${formatDay(r.when)}` : '' };
    }
    if (source === 'cdas' && data.daily?.cdas) {
        const d = data.daily.cdas;
        const r = lastValid(d.dates, d.series[key]);
        return { v: r.v, when: r.when ? `CDAS ${formatDay(r.when)}` : '' };
    }
    if (source === 'forecast' && data.seasonal) {
        const s = data.seasonal;
        const i = Math.min(step, s.months.length - 1);
        return { v: s.mean[key] ? s.mean[key][i] : null, when: `${formatMonth(s.months[i])} · ${s.model} mean` };
    }
    const m = data.monthly;
    const r = lastValid(m.months, m.series[key]);
    return { v: r.v, when: r.when ? `ERSSTv6 ${formatMonth(r.when)}` : '' };
}

export class ModesMapLayer {
    private group: L.LayerGroup;
    private onSelect: (id: string) => void;

    constructor(onSelect: (id: string) => void) {
        this.onSelect = onSelect;
        this.group = new L.LayerGroup([]);
        this.group.addTo(map);
    }

    destroy(): void {
        this.group.clearLayers();
        this.group.remove();
    }

    render(data: ModesData | null, opts: MapRenderOptions): void {
        try {
            this.group.clearLayers();
            if (data && opts.visible) {
                this.draw(data, opts);
            }
        } catch (e) {
            // a drawing problem must never break the plugin pane
            console.error('windy-plugin-climate-modes: map overlay failed', e);
        }
    }

    private add(layer: L.Layer): void {
        this.group.addLayer(layer);
    }

    private draw(data: ModesData, opts: MapRenderOptions): void {
        const modes = MODES.filter(m => m.map && opts.layers[m.map.layer]);
        for (const mode of modes) {
            const spec = mode.map!;
            const sel = opts.selected === mode.id;
            const boxVals = spec.boxes.map(b => mapValue(data, b.key, opts.source, opts.step));
            const value = mapValue(data, spec.valueKey || mode.key!, opts.source, opts.step);
            for (const offset of WORLD_COPIES) {
                spec.boxes.forEach((b, i) => {
                    const [s, n, w, e] = b.box;
                    this.add(
                        new L.Polygon(rect(s, n, w + offset, e + offset), {
                            color: '#ffffff',
                            opacity: sel ? 1 : 0.7,
                            weight: sel ? 2.5 : 1.2,
                            fill: true,
                            fillColor: anomalyColor(boxVals[i].v, FULL_SCALE),
                            fillOpacity: 0.55,
                            interactive: false,
                        }),
                    );
                });
                if (spec.label) {
                    this.label(mode, [spec.label[0], spec.label[1] + offset], !!spec.above, value.v, boxVals, data, opts, sel);
                } else {
                    spec.boxes.forEach((b, i) => this.tag(mode, b.tag || mode.short, b.box, offset, boxVals[i].v, sel));
                }
            }
        }
    }

    /** small clickable value tag along the bottom edge of a box */
    private tag(mode: ModeDef, text: string, box: [number, number, number, number], offset: number, v: Num, sel: boolean): void {
        const [s, , w, e] = box;
        const phase = phaseOf(mode, v);
        const html =
            `<div class="cm-tag${sel ? ' cm-tag--sel' : ''}" style="border-color:${PHASE_COLORS[phase]}">` +
            `${text} <b style="color:${PHASE_COLORS[phase]}">${fmt(v, 1)}</b></div>`;
        const marker = new L.Marker([s, (w + e) / 2 + offset], {
            icon: new L.DivIcon({ className: 'cm-label-icon', html, iconSize: [100, 18], iconAnchor: [50, -2] }),
            interactive: true,
        });
        marker.on('click', () => this.onSelect(mode.id));
        this.add(marker);
    }

    private label(
        mode: ModeDef,
        at: [number, number],
        above: boolean,
        value: Num,
        boxVals: { v: Num }[],
        data: ModesData,
        opts: MapRenderOptions,
        selected: boolean,
    ): void {
        const phase = phaseOf(mode, value);
        const strength = strengthOf(mode, value);
        let sub = phaseLabel(mode, value) + (strength ? ` (${strength})` : '');
        if (mode.id === 'roni') {
            sub += ` · abs ${fmt(boxVals[0].v, 1)}`;
        } else if (mode.map!.boxes.length === 2) {
            sub += ` · ${fmt(boxVals[0].v, 1)} / ${fmt(boxVals[1].v, 1)}`;
        }
        let share = '';
        if (opts.source === 'forecast' && data.seasonal && data.seasonal.members[mode.key!]) {
            const sh = memberShares(mode, data.seasonal.members[mode.key!], Math.min(opts.step, data.seasonal.months.length - 1));
            share = `<small>${Math.round(sh.pos * 100)}% ${mode.pos} · ${Math.round(sh.neg * 100)}% ${mode.neg}</small>`;
        }
        const html =
            `<div class="cm-label cm-label--${phase}${selected ? ' cm-label--sel' : ''}" style="border-color:${PHASE_COLORS[phase]}">` +
            `<b>${mode.short}</b> <span class="cm-val" style="color:${PHASE_COLORS[phase]}">${fmt(value)}${mode.unit === '°C' ? '°' : ''}</span>` +
            `<small>${sub}</small>${share}</div>`;
        const w = 170;
        const h = share ? 52 : 38;
        const marker = new L.Marker(at, {
            icon: new L.DivIcon({ className: 'cm-label-icon', html, iconSize: [w, h], iconAnchor: [w / 2, above ? h : 0] }),
            interactive: true,
        });
        marker.on('click', () => this.onSelect(mode.id));
        this.add(marker);
    }
}
