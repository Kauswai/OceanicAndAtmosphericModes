/**
 * Draws the regional SST modes on Windy's main map: each mode's box(es) filled with the
 * SST anomaly, plus a clickable label with the index value and its phase.
 *
 * Leaflet GL (Windy's map) vector layers support neither tooltips nor reliable hover, so
 * all interaction goes through HTML (DivIcon) labels; colours are hex (Leaflet GL safe).
 */
// Devtools snapshots W.map at import time. Resolve it on each attach so
// the pane can recover if Windy initializes the map after the menu opens.
declare const W: { map?: typeof import('@windy/map') };

import { forecastIndex, mapReadings, mapSourceInfo } from './mapOverlay';
import { MODES, anomalyColor, fmt, memberShares, phaseLabel, phaseOf, strengthOf } from './modes';

import type { MapSource, MapValue } from './mapOverlay';

import type { MapLayerId, ModeDef, ModesData, Num, Phase } from './modes';

/** Draw everything at these longitude offsets so wrapped world copies show it too */
const WORLD_COPIES = [-360, 0, 360];

/** SST anomaly giving the most saturated fill */
const FULL_SCALE = 3;

const PHASE_COLORS: Record<Phase, string> = { pos: '#ff6b4a', neg: '#4aa3ff', neutral: '#d0d6de' };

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

export class ModesMapLayer {
    private group: L.LayerGroup;
    private onSelect: (id: string) => void;

    constructor(onSelect: (id: string) => void) {
        const map = W.map?.map;
        if (!map) {
            throw new Error('Windy map is not ready');
        }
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
        const sourceInfo = mapSourceInfo(data, opts.source, opts.step);
        for (const mode of modes) {
            const spec = mode.map!;
            const sel = opts.selected === mode.id;
            const { value, boxes, readings } = mapReadings(data, mode, opts.source, opts.step);
            for (const offset of WORLD_COPIES) {
                spec.boxes.forEach((b, i) => {
                    const [s, n, w, e] = b.box;
                    this.add(
                        new L.Polygon(rect(s, n, w + offset, e + offset), {
                            color: '#ffffff',
                            opacity: sel ? 1 : 0.7,
                            weight: sel ? 2.5 : 1.2,
                            fill: true,
                            fillColor: anomalyColor(boxes[i].v, FULL_SCALE),
                            fillOpacity: boxes[i].v === null ? 0 : 0.55,
                            interactive: false,
                        }),
                    );
                });
                if (spec.label) {
                    const title = [sourceInfo, ...readings.map(r => `${r.name} · ${r.when}`)].filter(Boolean).join('\n');
                    this.label(mode, [spec.label[0], spec.label[1] + offset], !!spec.above, value.v, boxes, data, opts, sel, title);
                } else {
                    spec.boxes.forEach((b, i) => {
                        const title = [sourceInfo, boxes[i].when].filter(Boolean).join('\n');
                        this.tag(mode, boxes[i].name, b.box, offset, boxes[i].v, sel, title);
                    });
                }
            }
        }
    }

    /** small clickable value tag along the bottom edge of a box */
    private tag(mode: ModeDef, text: string, box: [number, number, number, number], offset: number, v: Num, sel: boolean, title: string): void {
        const [s, , w, e] = box;
        const phase = phaseOf(mode, v);
        const html =
            `<div class="cm-tag${sel ? ' cm-tag--sel' : ''}" style="border-color:${PHASE_COLORS[phase]}">` +
            `${text} <b style="color:${PHASE_COLORS[phase]}">${fmt(v, 1)}</b></div>`;
        const marker = new L.Marker([s, (w + e) / 2 + offset], {
            icon: new L.DivIcon({ className: 'cm-label-icon', html, iconSize: [100, 18], iconAnchor: [50, -2] }),
            interactive: true,
            title,
        });
        marker.on('click', () => this.onSelect(mode.id));
        this.add(marker);
    }

    private label(
        mode: ModeDef,
        at: [number, number],
        above: boolean,
        value: Num,
        boxVals: MapValue[],
        data: ModesData,
        opts: MapRenderOptions,
        selected: boolean,
        title: string,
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
        if (value !== null && opts.source === 'forecast' && data.seasonal?.members[mode.key!]) {
            const sh = memberShares(mode, data.seasonal.members[mode.key!], forecastIndex(data.seasonal.months, opts.step));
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
            title,
        });
        marker.on('click', () => this.onSelect(mode.id));
        this.add(marker);
    }
}
