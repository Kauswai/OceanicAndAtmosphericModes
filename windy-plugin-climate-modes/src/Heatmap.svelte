<div class="hm" bind:clientWidth={width}>
    <div class="hm__title size-xs">{spec.name} <span class="muted">({spec.unit})</span></div>
    <div class="hm__wrap" style:height="{H}px">
        <canvas
            bind:this={canvas}
            style:width="{width}px"
            style:height="{H}px"
            on:mousemove={onMove}
            on:mouseleave={() => (tip = null)}
        />
        {#if tip}
            <div class="hm__tip size-xxs" style:left="{Math.min(tip.x + 10, width - 150)}px" style:top="{Math.max(0, tip.y - 34)}px">
                {tip.text}
            </div>
        {/if}
    </div>
    <div class="hm__bar size-xxs">
        <span>{-range}</span>
        <div class="hm__grad" style:background={gradient} />
        <span>+{range} {spec.unit}</span>
        {#if spec.forecastFrom}<span class="muted">· dashed line: forecast starts</span>{/if}
    </div>
</div>

<script lang="ts">
    import { onMount } from 'svelte';
    import { anomalyColor, formatDay, formatMonth } from './modes';
    import type { HeatSpec, Num } from './modes';

    export let spec: HeatSpec;

    const H = 260;
    const ML = 44;
    const MR = 6;
    const MT = 6;
    const MB = 20;

    let width = 400;
    let canvas: HTMLCanvasElement;
    let tip: { x: number; y: number; text: string } | null = null;

    const isMonthly = (s: HeatSpec) => s.times.length > 0 && s.times[0].length === 7;
    const tOf = (label: string) => Date.parse(label.length === 7 ? `${label}-15T00:00:00Z` : `${label}T12:00:00Z`);

    function niceRange(s: HeatSpec): number {
        if (s.axis === 'hPa') {
            return 40;
        }
        const all = s.values.flat().filter((v): v is number => v !== null && Number.isFinite(v)).map(Math.abs).sort((a, b) => a - b);
        const q = all.length ? all[Math.floor(all.length * 0.98)] : 1;
        const steps = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20];
        return steps.find(x => x >= q) || Math.ceil(q);
    }

    $: range = niceRange(spec);
    $: gradient = `linear-gradient(to right, ${[-1, -0.5, -0.2, 0, 0.2, 0.5, 1].map(f => anomalyColor(f * range, range)).join(', ')})`;
    $: times = spec.times.map(tOf);
    $: logp = (p: number) => Math.log(p);

    /** plot coordinates of a (time index, y index) cell */
    function geometry(w: number) {
        const pw = w - ML - MR;
        const ph = H - MT - MB;
        if (spec.axis === 'lon') {
            const y0 = spec.ys[0];
            const y1 = spec.ys[spec.ys.length - 1];
            const dy = spec.ys.length > 1 ? (y1 - y0) / (spec.ys.length - 1) : 1;
            const t0 = times[0];
            const t1 = times[times.length - 1];
            const dt = times.length > 1 ? (t1 - t0) / (times.length - 1) : 1;
            const X = (lon: number) => ML + ((lon - (y0 - dy / 2)) / (y1 - y0 + dy)) * pw;
            const Y = (t: number) => MT + ((t - (t0 - dt / 2)) / (t1 - t0 + dt)) * ph;
            return { pw, ph, X, Y, dy, dt };
        }
        const t0 = times[0];
        const t1 = times[times.length - 1];
        const dt = times.length > 1 ? (t1 - t0) / (times.length - 1) : 1;
        const top = logp(Math.min(...spec.ys));
        const bot = logp(Math.max(...spec.ys));
        const X = (t: number) => ML + ((t - (t0 - dt / 2)) / (t1 - t0 + dt)) * pw;
        const Y = (p: number) => MT + ((logp(p) - top) / (bot - top || 1)) * ph;
        return { pw, ph, X, Y, dy: 0, dt };
    }

    /** pressure-level cell edges (geometric midpoints) */
    function pEdges(ys: number[]): [number, number][] {
        return ys.map((p, j) => {
            const up = j > 0 ? Math.sqrt(p * ys[j - 1]) : p;
            const dn = j < ys.length - 1 ? Math.sqrt(p * ys[j + 1]) : p;
            return [Math.min(up, dn), Math.max(up, dn)];
        });
    }

    function lonLabel(lon: number): string {
        const l = ((lon + 540) % 360) - 180;
        return l === 0 ? '0' : Math.abs(l) === 180 ? '180' : `${Math.abs(l)}${l > 0 ? 'E' : 'W'}`;
    }

    function draw(w: number, s: HeatSpec, _c?: HTMLCanvasElement) {
        if (!canvas || !s.times.length || w < 50) {
            return;
        }
        const dpr = window.devicePixelRatio || 1;
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(H * dpr);
        const ctx = canvas.getContext('2d')!;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, H);
        const g = geometry(w);
        ctx.font = '10px sans-serif';
        ctx.fillStyle = '#c9d1d9';
        ctx.strokeStyle = 'rgba(255,255,255,0.25)';

        if (s.axis === 'lon') {
            s.times.forEach((_, i) => {
                const ya = g.Y(times[i] - g.dt / 2);
                const yb = g.Y(times[i] + g.dt / 2);
                s.ys.forEach((lon, j) => {
                    const v = s.values[i][j];
                    if (v === null || !Number.isFinite(v)) {
                        return;
                    }
                    ctx.fillStyle = anomalyColor(v, range);
                    const xa = g.X(lon - g.dy / 2);
                    const xb = g.X(lon + g.dy / 2);
                    ctx.fillRect(xa, ya, xb - xa + 0.6, yb - ya + 0.6);
                });
            });
            // longitude ticks
            ctx.fillStyle = '#c9d1d9';
            ctx.textAlign = 'center';
            for (let lon = 120; lon <= 280; lon += 30) {
                if (lon >= s.ys[0] && lon <= s.ys[s.ys.length - 1]) {
                    const x = g.X(lon);
                    ctx.fillText(lonLabel(lon), x, H - 6);
                    ctx.beginPath();
                    ctx.moveTo(x, MT);
                    ctx.lineTo(x, H - MB);
                    ctx.stroke();
                }
            }
            // month ticks (time runs down)
            ctx.textAlign = 'right';
            monthTicks().forEach(t => {
                const y = g.Y(t);
                ctx.fillText(new Date(t).toLocaleString('en', { month: 'short', timeZone: 'UTC' }), ML - 4, y + 3);
                ctx.beginPath();
                ctx.moveTo(ML, y);
                ctx.lineTo(w - MR, y);
                ctx.stroke();
            });
            if (s.forecastFrom) {
                const y = g.Y(tOf(s.forecastFrom) - g.dt / 2);
                dashed(ctx, ML, y, w - MR, y);
            }
        } else {
            const edges = pEdges(s.ys);
            s.times.forEach((_, i) => {
                const xa = g.X(times[i] - g.dt / 2);
                const xb = g.X(times[i] + g.dt / 2);
                s.ys.forEach((_, j) => {
                    const v = s.values[i][j];
                    if (v === null || !Number.isFinite(v)) {
                        return;
                    }
                    ctx.fillStyle = anomalyColor(v, range);
                    const ya = g.Y(edges[j][0]);
                    const yb = g.Y(edges[j][1]);
                    ctx.fillRect(xa, ya, xb - xa + 0.6, yb - ya + 0.6);
                });
            });
            // zero contour hint: none; pressure ticks
            ctx.fillStyle = '#c9d1d9';
            ctx.textAlign = 'right';
            s.ys.forEach(p => {
                if ([100, 70, 50, 30, 20, 10, 5, 2, 1].includes(p)) {
                    const y = g.Y(p);
                    ctx.fillText(`${p}`, ML - 4, y + 3);
                }
            });
            ctx.save();
            ctx.translate(10, MT + g.ph / 2);
            ctx.rotate(-Math.PI / 2);
            ctx.textAlign = 'center';
            ctx.fillText('hPa', 0, 0);
            ctx.restore();
            ctx.textAlign = 'center';
            const ticks = monthly ? yearTicks() : monthTicks();
            ticks.forEach(t => {
                const x = g.X(t);
                const d = new Date(t);
                ctx.fillText(monthly ? `${d.getUTCFullYear()}` : d.toLocaleString('en', { month: 'short', timeZone: 'UTC' }), x, H - 6);
                ctx.beginPath();
                ctx.moveTo(x, MT);
                ctx.lineTo(x, H - MB);
                ctx.stroke();
            });
            if (s.forecastFrom) {
                const x = g.X(tOf(s.forecastFrom) - g.dt / 2);
                dashed(ctx, x, MT, x, H - MB);
            }
        }
    }

    function dashed(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number) {
        ctx.save();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
        ctx.restore();
    }

    $: monthly = isMonthly(spec);

    function monthTicks(): number[] {
        const out: number[] = [];
        if (!times.length) {
            return out;
        }
        const a = new Date(times[0]);
        const n = (new Date(times[times.length - 1]).getUTCFullYear() - a.getUTCFullYear()) * 12 + 13;
        const span = (times[times.length - 1] - times[0]) / 86400000;
        const every = span > 300 ? 2 : 1;
        for (let k = 1; k <= n; k += every) {
            const t = Date.UTC(a.getUTCFullYear(), a.getUTCMonth() + k, 1);
            if (t > times[0] && t < times[times.length - 1]) {
                out.push(t);
            }
        }
        return out;
    }

    function yearTicks(): number[] {
        const out: number[] = [];
        const y0 = new Date(times[0]).getUTCFullYear();
        const y1 = new Date(times[times.length - 1]).getUTCFullYear();
        const every = y1 - y0 > 6 ? 2 : 1;
        for (let y = y0 + 1; y <= y1; y += every) {
            out.push(Date.UTC(y, 0, 1));
        }
        return out;
    }

    function onMove(e: MouseEvent) {
        const r = canvas.getBoundingClientRect();
        const x = e.clientX - r.left;
        const y = e.clientY - r.top;
        const g = geometry(width);
        let i = -1;
        let j = -1;
        if (spec.axis === 'lon') {
            const t = times[0] - g.dt / 2 + ((y - MT) / g.ph) * (times[times.length - 1] - times[0] + g.dt);
            i = nearest(times, t);
            const lon = spec.ys[0] - g.dy / 2 + ((x - ML) / g.pw) * (spec.ys[spec.ys.length - 1] - spec.ys[0] + g.dy);
            j = nearest(spec.ys, lon);
        } else {
            const t = times[0] - g.dt / 2 + ((x - ML) / g.pw) * (times[times.length - 1] - times[0] + g.dt);
            i = nearest(times, t);
            j = nearest(spec.ys.map(p => g.Y(p)), y);
        }
        if (x < ML || x > width - MR || y < MT || y > H - MB || i < 0 || j < 0) {
            tip = null;
            return;
        }
        const v: Num = spec.values[i][j];
        const when = monthly ? formatMonth(spec.times[i]) : formatDay(spec.times[i]);
        const where = spec.axis === 'lon' ? lonLabel(spec.ys[j]) : `${spec.ys[j]} hPa`;
        const fc = spec.forecastFrom && spec.times[i] >= spec.forecastFrom ? ' (forecast)' : '';
        tip = { x, y, text: `${when}${fc} · ${where}: ${v === null ? '–' : v.toFixed(1)} ${spec.unit}` };
    }

    function nearest(arr: number[], v: number): number {
        let best = -1;
        let d = Infinity;
        arr.forEach((a, k) => {
            const dd = Math.abs(a - v);
            if (dd < d) {
                d = dd;
                best = k;
            }
        });
        return best;
    }

    $: draw(width, spec, canvas);
    onMount(() => {
        draw(width, spec, canvas);
        const ro = new ResizeObserver(() => draw(canvas?.parentElement?.clientWidth || width, spec, canvas));
        canvas && ro.observe(canvas.parentElement!);
        return () => ro.disconnect();
    });
</script>

<style lang="less">
    .hm {
        margin: 6px 0 10px;
        &__title {
            margin-bottom: 3px;
        }
        &__wrap {
            position: relative;
        }
        canvas {
            display: block;
        }
        &__tip {
            position: absolute;
            pointer-events: none;
            background: rgba(20, 24, 30, 0.92);
            border: 1px solid rgba(255, 255, 255, 0.2);
            padding: 2px 6px;
            border-radius: 3px;
            white-space: nowrap;
        }
        &__bar {
            display: flex;
            align-items: center;
            gap: 6px;
            margin-top: 3px;
        }
        &__grad {
            width: 120px;
            height: 8px;
            border-radius: 2px;
        }
    }
</style>
