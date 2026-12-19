import { formatMonth } from './modes';

import type { ModeDef, ModesData, Num } from './modes';

export type MapSource = 'week' | 'cdas' | 'month' | 'forecast';

export const MAP_SOURCES: { id: MapSource; label: string; period: string }[] = [
    { id: 'week', label: 'OISST · last 7 days', period: 'Mean of up to 7 available daily values' },
    { id: 'cdas', label: 'CDAS · latest day', period: 'Daily analysis' },
    { id: 'month', label: 'ERSSTv6 · latest month', period: 'Monthly mean' },
    { id: 'forecast', label: 'CFSv2 · forecast month', period: 'Monthly ensemble mean' },
];

export function forecastIndex(months: string[], step: number): number {
    return Math.max(0, Math.min(Number.isInteger(step) ? step : 0, months.length - 1));
}

export function mapSourceInfo(data: ModesData, source: MapSource, step: number): string | null {
    const block = {
        week: data.daily?.oisst,
        cdas: data.daily?.cdas,
        month: data.monthly,
        forecast: data.seasonal,
    }[source];
    if (!block) {
        return null;
    }
    const period = MAP_SOURCES.find(item => item.id === source)!.period;
    if (source === 'forecast' && data.seasonal) {
        const { model, init, months } = data.seasonal;
        const valid = months[forecastIndex(months, step)];
        return valid ? `${model} · ${block.source} · ${period} for ${formatMonth(valid)} · Initialized ${formatMonth(init)}` : null;
    }
    return `${block.source} · ${period}`;
}

export interface MapValue {
    v: Num;
    when: string;
}

const UNAVAILABLE: MapValue = { v: null, when: 'Unavailable for this source and period' };

function latest(labels: string[], values: Num[] | undefined, count: number, monthly = false): MapValue {
    if (!values) {
        return UNAVAILABLE;
    }
    const samples: { date: string; value: number }[] = [];
    for (let i = Math.min(labels.length, values.length) - 1; i >= 0 && samples.length < count; i--) {
        const value = values[i];
        if (labels[i] && value != null && Number.isFinite(value)) {
            samples.push({ date: labels[i], value });
        }
    }
    if (!samples.length) {
        return UNAVAILABLE;
    }
    const end = samples[0].date;
    const start = samples[samples.length - 1].date;
    const v = samples.reduce((sum, sample) => sum + sample.value, 0) / samples.length;
    const date = monthly ? formatMonth(end) : end;
    return {
        v,
        when: count === 1 ? date : `${samples.length} daily samples · ${start === end ? end : `${start} to ${end}`}`,
    };
}

export function mapValue(data: ModesData, key: string, source: MapSource, step: number): MapValue {
    switch (source) {
        case 'week':
        case 'cdas': {
            const daily = source === 'week' ? data.daily?.oisst : data.daily?.cdas;
            return daily ? latest(daily.dates, daily.series[key], source === 'week' ? 7 : 1) : UNAVAILABLE;
        }
        case 'month':
            return latest(data.monthly.months, data.monthly.series[key], 1, true);
        case 'forecast': {
            const seasonal = data.seasonal;
            if (!seasonal?.months.length) {
                return UNAVAILABLE;
            }
            const i = forecastIndex(seasonal.months, step);
            const v = seasonal.mean[key]?.[i];
            return v != null && Number.isFinite(v) && seasonal.months[i]
                ? { v, when: formatMonth(seasonal.months[i]) }
                : UNAVAILABLE;
        }
    }
}

export function mapReadings(data: ModesData, mode: ModeDef, source: MapSource, step: number) {
    const spec = mode.map!;
    const valueKey = spec.valueKey || mode.key!;
    const boxes = spec.boxes.map(box => ({
        name: box.tag || mode.short,
        ...mapValue(data, box.key, source, step),
    }));
    const value = mapValue(data, valueKey, source, step);
    return {
        value,
        boxes,
        readings: spec.boxes.some(box => box.key === valueKey) ? boxes : [{ name: mode.short, ...value }, ...boxes],
    };
}
