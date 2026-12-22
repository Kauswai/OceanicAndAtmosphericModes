<div class="sv" bind:clientWidth={width}>
    {#if loading}
        <div class="cm-msg size-s">Loading the depth section…</div>
    {:else if err}
        <div class="cm-msg cm-msg--error size-s">Could not load the depth section: {err}</div>
    {:else if sec}
        <div class="sv__title size-xs">
            {sec.name} <span class="muted">(°C)</span>
        </div>
        <div class="sv__row size-xs">
            <button class="chip" on:click={() => go(-1)} disabled={idx <= 0} title="Previous pentad">‹</button>
            <input
                type="range"
                min="0"
                max={sec.dates.length - 1}
                step="1"
                bind:value={idx}
                on:input={() => (playing = false)}
                aria-label="Pentad"
            />
            <button class="chip" on:click={() => go(1)} disabled={idx >= sec.dates.length - 1} title="Next pentad">›</button>
            <button class="chip" class:chip--on={playing} on:click={togglePlay} title="Animate the last months">
                {playing ? '❚❚' : '▶'}
            </button>
            <b class="sv__date">{formatDay(sec.dates[idx])}</b>
        </div>
        <div class="sv__wrap" style:height="{H}px">
            <canvas
                bind:this={canvas}
                style:width="{width}px"
                style:height="{H}px"
                on:mousemove={onMove}
                on:mouseleave={() => (tip = null)}
            />
            {#if tip}
                <div class="sv__tip size-xxs" style:left="{Math.min(tip.x + 10, width - 190)}px" style:top="{Math.max(0, tip.y - 40)}px">
                    <TipLines lines={tip.lines} />
                </div>
            {/if}
        </div>
        <div class="sv__bar size-xxs">
            <span>−{range}</span>
            <div class="sv__grad" style:background={gradient} />
            <span>+{range} °C</span>
            <span class="sv__key"><i class="solid" /> 20 °C isotherm</span>
            <span class="sv__key"><i class="dash" /> its 1991–2020 normal</span>
        </div>
        {#if stats}
            <div class="sv__stats size-xs">
                <div>Warmest: <b>{fmt(stats.max, 1)} °C</b> at {lonLabel(stats.maxLon)}, {Math.round(stats.maxZ)} m</div>
                <div>Coolest: <b>{fmt(stats.min, 1)} °C</b> at {lonLabel(stats.minLon)}, {Math.round(stats.minZ)} m</div>
                <div>
                    20 °C isotherm vs normal: 120°E–180° <b>{fmt(stats.dW, 0)} m</b> · 140°W–80°W <b>{fmt(stats.dE, 0)} m</b>
                    <span class="muted">(deeper +, shallower −)</span>
                </div>
            </div>
        {/if}
    {/if}
</div>

<script lang="ts">
    import { b, line as tipLine } from './safeText';
    import TipLines from './TipLines.svelte';

    import type { TipLine } from './safeText';
    import { onDestroy, onMount } from 'svelte';
    import { anomalyColor, fmt, formatDay, loadSection } from './modes';
    import type { Num, SectionData } from './modes';

    const H = 250;
    const ML = 38;
    const MR = 6;
    const MT = 6;
    const MB = 20;
    const ZMAX = 460;

    let width = 400;
    let canvas: HTMLCanvasElement;
    let sec: SectionData | null = null;
    let loading = true;
    let err: string | null = null;
    let idx = 0;
    let playing = false;
    let timer: ReturnType<typeof setInterval> | null = null;
    let tip: { x: number; y: number; lines: TipLine[] } | null = null;

    const val = (s: SectionData, i: number, z: number, x: number): Num => {
        const v = s.anom[i][z][x];
        return v === null ? null : v * s.scale;
    };

    function niceRange(s: SectionData): number {
        const all: number[] = [];
        s.anom.slice(-24).forEach(t => t.forEach(r => r.forEach(v => v !== null && all.push(Math.abs(v * s.scale)))));
        all.sort((a, b) => a - b);
        const q = all.length ? all[Math.floor(all.length * 0.95)] : 1;
        return [1, 2, 3, 4, 5, 6, 8, 10, 12, 15].find(x => x >= q) || Math.ceil(q);
    }

    $: range = sec ? niceRange(sec) : 4;
    $: gradient = `linear-gradient(to right, ${[-1, -0.5, -0.2, 0, 0.2, 0.5, 1].map(f => anomalyColor(f * range, range)).join(', ')})`;
    $: stats = sec ? statsAt(sec, idx) : null;

    /** depth cell edges (midpoints between levels) */
    function zEdges(d: number[]): [number, number][] {
        return d.map((z, k) => [k === 0 ? 0 : (z + d[k - 1]) / 2, k === d.length - 1 ? Math.min(ZMAX, z + (z - d[k - 1]) / 2) : (z + d[k + 1]) / 2]);
    }

    function geometry(w: number, s: SectionData) {
        const pw = w - ML - MR;
        const ph = H - MT - MB;
        const dx = s.lons.length > 1 ? s.lons[1] - s.lons[0] : 2;
        const x0 = s.lons[0] - dx / 2;
        const x1 = s.lons[s.lons.length - 1] + dx / 2;
        const X = (lon: number) => ML + ((lon - x0) / (x1 - x0)) * pw;
        const Y = (z: number) => MT + (z / ZMAX) * ph;
        return { pw, ph, X, Y, dx, x0, x1 };
    }

    function lonLabel(lon: number): string {
        const l = ((lon + 540) % 360) - 180;
        return Math.round(l) === 0 ? '0' : Math.abs(Math.round(l)) === 180 ? '180°' : `${Math.abs(Math.round(l))}°${l > 0 ? 'E' : 'W'}`;
    }

    function line(ctx: CanvasRenderingContext2D, s: SectionData, g: ReturnType<typeof geometry>, ys: Num[], dash: boolean) {
        ctx.save();
        ctx.setLineDash(dash ? [5, 4] : []);
        ctx.beginPath();
        let pen = false;
        s.lons.forEach((lon, j) => {
            const z = ys[j];
            if (z === null) {
                pen = false;
                return;
            }
            const x = g.X(lon);
            const y = g.Y(z);
            pen ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
            pen = true;
        });
        // black line with a light halo so it reads on both warm and cool colours
        ctx.strokeStyle = 'rgba(255,255,255,0.75)';
        ctx.lineWidth = 3.2;
        ctx.stroke();
        ctx.strokeStyle = '#111';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.restore();
    }

    function draw(w: number, s: SectionData | null, i: number, _c?: HTMLCanvasElement) {
        if (!canvas || !s || w < 50) {
            return;
        }
        const dpr = window.devicePixelRatio || 1;
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(H * dpr);
        const ctx = canvas.getContext('2d')!;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, H);
        const g = geometry(w, s);
        const ze = zEdges(s.depths);
        ctx.fillStyle = '#3a3f47';
        ctx.fillRect(ML, MT, g.pw, g.ph);
        s.depths.forEach((_, k) => {
            const ya = g.Y(ze[k][0]);
            const yb = g.Y(ze[k][1]);
            s.lons.forEach((lon, j) => {
                const v = val(s, i, k, j);
                if (v === null) {
                    return;
                }
                ctx.fillStyle = anomalyColor(v, range);
                const xa = g.X(lon - g.dx / 2);
                const xb = g.X(lon + g.dx / 2);
                ctx.fillRect(xa, ya, xb - xa + 0.6, yb - ya + 0.6);
            });
        });
        line(ctx, s, g, s.d20clim[i], true);
        line(ctx, s, g, s.d20[i], false);
        // axes
        ctx.font = '10px sans-serif';
        ctx.fillStyle = '#c9d1d9';
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.textAlign = 'center';
        for (let lon = 120; lon <= 280; lon += 20) {
            if (lon < g.x0 || lon > g.x1) {
                continue;
            }
            const x = g.X(lon);
            ctx.fillText(lonLabel(lon), x, H - 6);
            ctx.beginPath();
            ctx.moveTo(x, MT);
            ctx.lineTo(x, H - MB);
            ctx.stroke();
        }
        ctx.textAlign = 'right';
        for (let z = 0; z <= 400; z += 100) {
            const y = g.Y(z);
            ctx.fillText(`${z}`, ML - 4, y + (z === 0 ? 8 : 3));
            ctx.beginPath();
            ctx.moveTo(ML, y);
            ctx.lineTo(w - MR, y);
            ctx.stroke();
        }
        ctx.save();
        ctx.translate(9, MT + g.ph / 2);
        ctx.rotate(-Math.PI / 2);
        ctx.textAlign = 'center';
        ctx.fillText('depth (m)', 0, 0);
        ctx.restore();
    }

    function meanOf(xs: Num[]): number | null {
        const v = xs.filter((x): x is number => x !== null);
        return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
    }

    function statsAt(s: SectionData, i: number) {
        let max = -Infinity;
        let min = Infinity;
        let maxLon = 0;
        let maxZ = 0;
        let minLon = 0;
        let minZ = 0;
        s.depths.forEach((z, k) =>
            s.lons.forEach((lon, j) => {
                const v = val(s, i, k, j);
                if (v === null) {
                    return;
                }
                if (v > max) {
                    [max, maxLon, maxZ] = [v, lon, z];
                }
                if (v < min) {
                    [min, minLon, minZ] = [v, lon, z];
                }
            }),
        );
        const diff = (a: number, b: number) =>
            meanOf(s.lons.map((lon, j) => (lon >= a && lon <= b && s.d20[i][j] !== null && s.d20clim[i][j] !== null ? s.d20[i][j]! - s.d20clim[i][j]! : null)));
        return { max, min, maxLon, maxZ, minLon, minZ, dW: diff(120, 180), dE: diff(220, 280) };
    }

    function onMove(e: MouseEvent) {
        if (!sec) {
            return;
        }
        const r = canvas.getBoundingClientRect();
        const x = e.clientX - r.left;
        const y = e.clientY - r.top;
        const g = geometry(width, sec);
        if (x < ML || x > width - MR || y < MT || y > H - MB) {
            tip = null;
            return;
        }
        const lon = g.x0 + ((x - ML) / g.pw) * (g.x1 - g.x0);
        const z = ((y - MT) / g.ph) * ZMAX;
        const j = nearest(sec.lons, lon);
        const ze = zEdges(sec.depths);
        const k = ze.findIndex(([a, b]) => z >= a && z < b);
        const v = k >= 0 ? val(sec, idx, k, j) : null;
        const d = sec.d20[idx][j];
        const dc = sec.d20clim[idx][j];
        tip = {
            x,
            y,
            lines: [
                tipLine(`${lonLabel(sec.lons[j])}, ${k >= 0 ? sec.depths[k] : Math.round(z)} m: `, b(`${v === null ? '–' : fmt(v, 1)} °C`)),
                tipLine(`20 °C at ${d ?? '–'} m (normal ${dc ?? '–'} m)`),
            ],
        };
    }

    function nearest(arr: number[], v: number): number {
        let best = 0;
        arr.forEach((a, k) => Math.abs(a - v) < Math.abs(arr[best] - v) && (best = k));
        return best;
    }

    function go(d: number) {
        playing = false;
        stop();
        if (sec) {
            idx = Math.max(0, Math.min(sec.dates.length - 1, idx + d));
        }
    }

    function stop() {
        if (timer) {
            clearInterval(timer);
            timer = null;
        }
    }

    function togglePlay() {
        if (!sec) {
            return;
        }
        playing = !playing;
        stop();
        if (playing) {
            const last = sec.dates.length - 1;
            if (idx >= last) {
                idx = Math.max(0, last - 24);
            }
            timer = setInterval(() => {
                if (!sec || idx >= sec.dates.length - 1) {
                    playing = false;
                    stop();
                    return;
                }
                idx += 1;
            }, 450);
        }
    }

    $: if (!playing) {
        stop();
    }
    $: draw(width, sec, idx, canvas);

    onMount(() => {
        loadSection()
            .then(s => {
                sec = s;
                idx = s.dates.length - 1;
            })
            .catch(e => (err = String(e?.message || e)))
            .finally(() => (loading = false));
        const ro = new ResizeObserver(() => draw(canvas?.parentElement?.clientWidth || width, sec, idx, canvas));
        const t = setInterval(() => canvas && (ro.observe(canvas.parentElement!), clearInterval(t)), 100);
        return () => {
            clearInterval(t);
            ro.disconnect();
        };
    });
    onDestroy(stop);
</script>

<style lang="less">
    .chip {
        padding: 1px 8px;
        border: 1px solid rgba(255, 255, 255, 0.25);
        border-radius: 10px;
        background: transparent;
        color: inherit;
        font-size: 11px;
        cursor: pointer;
        &--on {
            background: rgba(255, 255, 255, 0.2);
            border-color: rgba(255, 255, 255, 0.6);
        }
        &:disabled {
            opacity: 0.4;
            cursor: default;
        }
    }
    .cm-msg {
        padding: 8px;
        opacity: 0.85;
        &--error {
            color: #ff8a8a;
        }
    }
    .sv {
        margin: 6px 0 10px;
        &__title {
            margin-bottom: 3px;
        }
        &__row {
            display: flex;
            align-items: center;
            gap: 4px;
            margin-bottom: 4px;
            input[type='range'] {
                flex: 1;
                min-width: 60px;
            }
        }
        &__date {
            min-width: 82px;
            text-align: right;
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
            flex-wrap: wrap;
            align-items: center;
            gap: 6px;
            margin-top: 3px;
        }
        &__grad {
            width: 100px;
            height: 8px;
            border-radius: 2px;
        }
        &__key i {
            display: inline-block;
            width: 16px;
            vertical-align: middle;
            border-top: 2px solid #ddd;
            &.dash {
                border-top-style: dashed;
            }
        }
        &__stats {
            margin-top: 6px;
            line-height: 1.5;
        }
    }
</style>
