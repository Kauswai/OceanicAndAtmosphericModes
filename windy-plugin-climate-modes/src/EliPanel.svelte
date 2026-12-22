{#if !eli}
    <div class="cm-msg size-s">The ENSO Longitude Index is not in this data file yet; it appears after the next data update.</div>
{:else}
    {@const cls = classify(latest.v, climNow)}
    <div class="eh eh--{cls.phase}">
        <div class="eh__main">
            <div class="size-xs muted">ENSO Longitude Index · {formatDay(latest.date)} · 15-day mean</div>
            <div class="eh__val">{lonLabel(latest.v, 1)}</div>
            <div>{cls.label}</div>
        </div>
        <div class="eh__side size-xs">
            <div>Normal for the date <b>{lonLabel(climNow, 1)}</b></div>
            <div>Shift <b>{fmtShift(latest.v, climNow)}</b></div>
            {#if change30 !== null && latest.v !== null}<div>30-day change <b>{fmtShift(latest.v, change30)}</b></div>{/if}
        </div>
    </div>

    <div class="eli__ctl size-xs">
        <label>
            Compare with
            <select bind:value={cmp}>
                <option value="">none</option>
                {#each pastYears.slice().reverse() as y}<option value={y}>{y}</option>{/each}
            </select>
        </label>
        {#each PRESETS.filter(p => years.includes(p)) as p}
            <button class="chip" class:chip--on={cmp === p} on:click={() => (cmp = cmp === p ? '' : p)}>{p}</button>
        {/each}
        <label><input type="checkbox" bind:checked={showAll} /> all years</label>
    </div>

    <div class="eli__wrap" bind:clientWidth={width}>
        <svg {width} height={H} on:mousemove={onMove} on:mouseleave={() => (hover = null)} role="img" aria-label="ENSO Longitude Index by day of year">
            <rect x={ML} y={MT} width={pw} height={ph} class="eli__bg" />
            {#each xTicks as lon}
                <line x1={X(lon)} x2={X(lon)} y1={MT} y2={MT + ph} class="eli__grid" />
                <text x={X(lon)} y={H - 6} text-anchor="middle" class="eli__tick">{lonLabel(lon, 0)}</text>
            {/each}
            {#each MONTH_DOY as d, k}
                <line x1={ML} x2={ML + pw} y1={Y(d)} y2={Y(d)} class="eli__grid" />
                <text x={ML - 4} y={Y(d) + 3} text-anchor="end" class="eli__tick">{MONTHS[k]}</text>
            {/each}
            <text x={ML + 4} y={MT + ph - 6} class="eli__side eli__side--w">← La Niña</text>
            <text x={ML + pw - 4} y={MT + ph - 6} text-anchor="end" class="eli__side eli__side--e">El Niño →</text>

            {#if showAll}
                {#each pastYears as y (y)}
                    {#if y !== cmp}<path d={pathOf(eli.years[y], y)} class="eli__past" />{/if}
                {/each}
            {/if}
            <!-- shading between this year and the normal -->
            {#each fill as f}
                <line x1={X(f.c)} x2={X(f.v)} y1={Y(f.d)} y2={Y(f.d)} class={f.v >= f.c ? 'eli__fill--e' : 'eli__fill--w'} />
            {/each}
            <path d={pathOf(eli.clim, 'clim')} class="eli__clim" />
            {#if cmp && eli.years[cmp]}<path d={pathOf(eli.years[cmp], cmp)} class="eli__cmp" />{/if}
            <path d={pathOf(eli.years[curYear], curYear)} class="eli__cur" />
            {#if latest.v !== null}<circle cx={X(latest.v)} cy={Y(latestDoy)} r="4" class="eli__dot" />{/if}
            {#if hover}
                <line x1={ML} x2={ML + pw} y1={Y(hover.d)} y2={Y(hover.d)} class="eli__cross" />
            {/if}
        </svg>
        {#if hover}
            <div class="eli__tip size-xxs" style:left="{Math.min(hover.x + 12, width - 170)}px" style:top="{Math.max(0, hover.y - 50)}px">
                <b>{hover.label}</b><br />
                {curYear}: {lonLabel(hover.cur, 1)}<br />
                Normal: {lonLabel(hover.clim, 1)}
                {#if cmp}<br />{cmp}: {lonLabel(hover.cmp, 1)}{/if}
            </div>
        {/if}
        <div class="eli__legend size-xxs">
            <span><i class="cur" /> {curYear}</span>
            <span><i class="clim" /> normal {eli.climYears[0]}–{eli.climYears[1]}</span>
            {#if cmp}<span><i class="cmp" /> {cmp}</span>{/if}
            {#if showAll}<span><i class="past" /> {pastYears[0]}–{pastYears[pastYears.length - 1]}</span>{/if}
        </div>
    </div>

    <div class="eli__notes size-xs">
        <div class="eli__h">Eastness now</div>
        <ul>
            <li>
                Deep convection (SST above the tropical mean) is centred at <b>{lonLabel(latest.v, 1)}</b>,
                {fmtShift(latest.v, climNow)} of normal for {formatDay(latest.date).replace(/ \d{4}$/, '')}.
            </li>
            {#if rank}
                <li>
                    {rank.pos === 1 ? 'Farthest east' : `${ordinal(rank.pos)} farthest east`} for this date of {rank.n} years
                    ({pastYears[0]}–{curYear}).
                    {#if rank.pos > 1}Farther east: {rank.above.join(', ')}.{/if}
                </li>
            {/if}
            {#if peak}<li>This year's easternmost so far: {lonLabel(peak.v, 1)} on {formatDay(peak.date)}.</li>{/if}
            {#if analogues.length}
                <li>Closest years on this date: {analogues.map(a => `${a.y} (${lonLabel(a.v, 0)})`).join(', ')}.</li>
            {/if}
            {#if cmp && cmpNow !== null}
                <li>{cmp} on this date: {lonLabel(cmpNow, 1)}; its easternmost {lonLabel(cmpPeak?.v ?? null, 1)} on {cmpPeak ? formatDay(cmpPeak.date) : '–'}.</li>
            {/if}
        </ul>
        <div class="eli__h">How it is computed</div>
        <p>
            Each day the convective threshold is the mean SST over 5°S–5°N around the globe; the index is the average
            longitude of all Pacific points within 5°S–5°N (120°E–80°W) at or above it, smoothed with a 15-day trailing
            mean. It follows how far east the rising branch of the Walker circulation has moved, which no single
            Niño box captures. Data: {eli.source}.
        </p>
        <p>
            Williams &amp; Patricola (2018) winter classes: Modoki or central-Pacific El Niño at 160–175°E; extreme
            El Niño east of 185°E (175°W), as in 1982–83 and 1997–98; La Niña west of normal. Here the normal runs
            from about {lonLabel(climMin, 0)} in northern winter to {lonLabel(climMax, 0)} in summer, as the warm pool
            spreads east, so the label uses the shift from the date's normal (±3°) as well.
        </p>
        <p class="muted">
            Source: <a href="https://doi.org/10.1029/2018GL079203" target="_blank" rel="noopener">Williams &amp; Patricola 2018, GRL</a>.
            Values computed here from NOAA OISST v2.1; they can differ by a few degrees from other implementations
            (e.g. the domain's eastern edge or grid).
        </p>
    </div>
{/if}

<script lang="ts">
    import { formatDay } from './modes';
    import type { EliData, Num } from './modes';

    export let eli: EliData | null | undefined;

    const H = 430;
    const ML = 32;
    const MR = 8;
    const MT = 6;
    const MB = 18;
    const PRESETS = ['1982', '1997', '2015', '2023'];
    const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    /** 0-based day index (leap calendar) of each month start */
    const MONTH_DOY = [0, 31, 60, 91, 121, 152, 182, 213, 244, 274, 305, 335];

    let width = 380;
    let cmp = '';
    let showAll = true;
    let hover: { x: number; y: number; d: number; label: string; cur: Num; clim: Num; cmp: Num } | null = null;

    $: years = eli ? Object.keys(eli.years).sort() : [];
    $: curYear = years.length ? years[years.length - 1] : '';
    $: pastYears = years.slice(0, -1);
    $: latest = eli ? { date: eli.latest.date, v: eli.latest.value } : { date: '', v: null as Num };
    $: latestIdx = eli && latest.date ? dayIndex(latest.date) : 0;
    $: latestDoy = toLeap(latestIdx, +curYear);
    $: climNow = eli ? eli.clim[latestDoy] : null;
    $: change30 = eli && latestIdx >= 30 ? eli.years[curYear][latestIdx - 30] : null;
    $: pw = Math.max(50, width - ML - MR);
    $: ph = H - MT - MB;
    $: xmax = eli ? Math.min(280, Math.max(230, Math.ceil(maxOf(eli) / 10) * 10 + 5)) : 240;
    $: xmin = 125;
    $: xTicks = range(140, xmax, 20);
    $: fill = eli ? fillOf(eli, curYear) : [];
    $: rank = eli && latest.v !== null ? rankOf(eli, latestIdx) : null;
    $: peak = eli ? peakOf(eli.years[curYear], +curYear, latestIdx) : null;
    $: analogues = eli && latest.v !== null ? analoguesOf(eli, latestIdx, latest.v) : [];
    $: cmpNow = eli && cmp ? valueOn(eli.years[cmp], +cmp, latestDoy) : null;
    $: cmpPeak = eli && cmp ? peakOf(eli.years[cmp], +cmp, 400) : null;
    $: climVals = eli ? eli.clim.filter((v): v is number => v !== null) : [];
    $: climMin = climVals.length ? Math.min(...climVals) : null;
    $: climMax = climVals.length ? Math.max(...climVals) : null;

    const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
    /** index into a calendar year's array -> leap-calendar day (0..365) */
    const toLeap = (i: number, y: number) => (!isLeap(y) && i >= 59 ? i + 1 : i);
    const fromLeap = (d: number, y: number): number | null => (isLeap(y) ? d : d === 59 ? null : d > 59 ? d - 1 : d);
    const dayIndex = (iso: string) => Math.round((Date.parse(`${iso}T00:00:00Z`) - Date.UTC(+iso.slice(0, 4), 0, 1)) / 86400000);
    const range = (a: number, b: number, s: number) => Array.from({ length: Math.floor((b - a) / s) + 1 }, (_, k) => a + k * s);
    const X = (lon: number) => ML + ((lon - xmin) / (xmax - xmin)) * pw;
    const Y = (d: number) => MT + (d / 365) * ph;

    function maxOf(e: EliData): number {
        let m = 0;
        Object.values(e.years).forEach(a => a.forEach(v => v !== null && v > m && (m = v)));
        return m;
    }

    function valueOn(arr: Num[] | undefined, y: number, d: number): Num {
        if (!arr) {
            return null;
        }
        const i = fromLeap(d, y);
        return i === null ? null : (arr[i] ?? null);
    }

    function pathOf(arr: Num[] | undefined, y: string): string {
        if (!arr) {
            return '';
        }
        let s = '';
        let pen = false;
        arr.forEach((v, i) => {
            if (v === null) {
                pen = false;
                return;
            }
            const d = y === 'clim' ? i : toLeap(i, +y);
            s += `${pen ? 'L' : 'M'}${X(Math.min(xmax, Math.max(xmin, v))).toFixed(1)},${Y(d).toFixed(1)}`;
            pen = true;
        });
        return s;
    }

    function fillOf(e: EliData, y: string) {
        const out: { d: number; v: number; c: number }[] = [];
        (e.years[y] || []).forEach((v, i) => {
            const d = toLeap(i, +y);
            const c = e.clim[d];
            if (v !== null && c !== null) {
                out.push({ d, v: Math.min(xmax, v), c });
            }
        });
        return out;
    }

    function rankOf(e: EliData, i: number) {
        const d = toLeap(i, +curYear);
        const vals = years
            .map(y => ({ y, v: valueOn(e.years[y], +y, d) }))
            .filter((r): r is { y: string; v: number } => r.v !== null)
            .sort((a, b) => b.v - a.v);
        const pos = vals.findIndex(r => r.y === curYear) + 1;
        return pos ? { pos, n: vals.length, above: vals.slice(0, pos - 1).map(r => r.y) } : null;
    }

    function peakOf(arr: Num[] | undefined, y: number, upto: number) {
        if (!arr) {
            return null;
        }
        let best: { v: number; date: string } | null = null;
        arr.slice(0, upto + 1).forEach((v, i) => {
            if (v !== null && (!best || v > best.v)) {
                best = { v, date: new Date(Date.UTC(y, 0, 1 + i)).toISOString().slice(0, 10) };
            }
        });
        return best as { v: number; date: string } | null;
    }

    function analoguesOf(e: EliData, i: number, v: number) {
        const d = toLeap(i, +curYear);
        return pastYears
            .map(y => ({ y, v: valueOn(e.years[y], +y, d) }))
            .filter((r): r is { y: string; v: number } => r.v !== null)
            .sort((a, b) => Math.abs(a.v - v) - Math.abs(b.v - v))
            .slice(0, 3);
    }

    /** Williams & Patricola (2018) classes (defined for boreal winter), applied only when the index
     *  is clearly east or west of the normal for the date: the warm pool spreads east every summer. */
    function classify(v: Num, c: Num): { label: string; phase: 'pos' | 'neg' | 'neutral' } {
        if (v === null) {
            return { label: '–', phase: 'neutral' };
        }
        const d = c === null ? 0 : v - c;
        if (v >= 185) {
            return { label: 'Extreme / eastern-Pacific El Niño range (east of 175°W)', phase: 'pos' };
        }
        if (d >= 3) {
            return v >= 175
                ? { label: 'El Niño: convection east of the dateline', phase: 'pos' }
                : { label: 'Central-Pacific (Modoki) El Niño range, 160–175°E', phase: 'pos' };
        }
        if (d <= -3) {
            return { label: 'La Niña-like: convection west of normal', phase: 'neg' };
        }
        return { label: 'Near normal for the date', phase: 'neutral' };
    }

    function lonLabel(lon: Num, nd: number): string {
        if (lon === null || !Number.isFinite(lon)) {
            return '–';
        }
        if (Math.abs(lon - 180) < 0.05) {
            return '180°';
        }
        return lon < 180 ? `${lon.toFixed(nd)}°E` : `${(360 - lon).toFixed(nd)}°W`;
    }

    function fmtShift(v: Num, c: Num): string {
        if (v === null || c === null) {
            return '–';
        }
        const d = v - c;
        return Math.abs(d) < 0.05 ? 'unchanged' : `${Math.abs(d).toFixed(1)}° ${d > 0 ? 'east' : 'west'}`;
    }

    const ordinal = (n: number) => `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`;

    function onMove(e: MouseEvent) {
        if (!eli) {
            return;
        }
        const r = (e.currentTarget as SVGElement).getBoundingClientRect();
        const x = e.clientX - r.left;
        const y = e.clientY - r.top;
        if (y < MT || y > MT + ph) {
            hover = null;
            return;
        }
        const d = Math.max(0, Math.min(365, Math.round(((y - MT) / ph) * 365)));
        const date = new Date(Date.UTC(2000, 0, 1 + d));
        hover = {
            x,
            y,
            d,
            label: date.toLocaleString('en', { day: 'numeric', month: 'short', timeZone: 'UTC' }),
            cur: valueOn(eli.years[curYear], +curYear, d),
            clim: eli.clim[d],
            cmp: cmp ? valueOn(eli.years[cmp], +cmp, d) : null,
        };
    }
</script>

<style lang="less">
    .eh {
        display: flex;
        justify-content: space-between;
        gap: 10px;
        padding: 8px 10px;
        border: 1px solid rgba(255, 255, 255, 0.2);
        border-left: 4px solid #9aa3ad;
        border-radius: 4px;
        background: rgba(255, 255, 255, 0.04);
        &--pos {
            border-left-color: #ff6b4a;
        }
        &--neg {
            border-left-color: #4aa3ff;
        }
        &__val {
            font-size: 26px;
            font-weight: bold;
            line-height: 1.15;
        }
        &--pos &__val {
            color: #ff8a70;
        }
        &--neg &__val {
            color: #7fbfff;
        }
        &__side {
            text-align: right;
            line-height: 1.7;
        }
    }
    .cm-msg {
        padding: 8px;
        opacity: 0.85;
    }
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
    .eli__ctl {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px 6px;
        margin: 8px 0 4px;
        select {
            margin-left: 2px;
        }
    }
    .eli__wrap {
        position: relative;
        svg {
            display: block;
        }
    }
    .eli__bg {
        fill: rgba(255, 255, 255, 0.03);
    }
    .eli__grid {
        stroke: rgba(255, 255, 255, 0.13);
        stroke-dasharray: 2 3;
    }
    .eli__tick {
        fill: #c9d1d9;
        font-size: 10px;
    }
    .eli__side {
        font-size: 11px;
        font-weight: bold;
        &--w {
            fill: rgba(120, 140, 255, 0.55);
        }
        &--e {
            fill: rgba(255, 120, 120, 0.55);
        }
    }
    .eli__past {
        fill: none;
        stroke: rgba(200, 200, 200, 0.22);
        stroke-width: 0.8;
    }
    .eli__fill--e {
        stroke: rgba(255, 110, 110, 0.4);
        stroke-width: 1.4;
    }
    .eli__fill--w {
        stroke: rgba(120, 130, 255, 0.45);
        stroke-width: 1.4;
    }
    .eli__clim {
        fill: none;
        stroke: #f0f0f0;
        stroke-width: 2;
    }
    .eli__cmp {
        fill: none;
        stroke: #ffb347;
        stroke-width: 1.8;
    }
    .eli__cur {
        fill: none;
        stroke: #c85fd8;
        stroke-width: 2.4;
    }
    .eli__dot {
        fill: #c85fd8;
        stroke: #fff;
        stroke-width: 1;
    }
    .eli__cross {
        stroke: rgba(255, 255, 255, 0.5);
    }
    .eli__tip {
        position: absolute;
        pointer-events: none;
        background: rgba(20, 24, 30, 0.92);
        border: 1px solid rgba(255, 255, 255, 0.2);
        padding: 3px 6px;
        border-radius: 3px;
        white-space: nowrap;
    }
    .eli__legend {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin-top: 3px;
        i {
            display: inline-block;
            width: 14px;
            vertical-align: middle;
            border-top: 2px solid;
            &.cur {
                border-color: #c85fd8;
            }
            &.clim {
                border-color: #f0f0f0;
            }
            &.cmp {
                border-color: #ffb347;
            }
            &.past {
                border-color: rgba(200, 200, 200, 0.5);
                border-top-width: 1px;
            }
        }
    }
    .eli__notes {
        margin-top: 8px;
        line-height: 1.45;
        ul {
            margin: 2px 0 6px;
            padding-left: 16px;
        }
        p {
            margin: 3px 0;
        }
        a {
            color: #69e2dc;
        }
    }
    .eli__h {
        font-weight: bold;
        margin-top: 6px;
    }
</style>
