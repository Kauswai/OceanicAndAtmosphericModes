<div class="plugin__mobile-header">
    {title}
</div>
<section class="plugin__content cm" bind:this={sectionEl}>
    <div
        class="plugin__title plugin__title--chevron-back"
        on:click={() => bcast.emit('rqstOpen', 'menu')}
    >
        {title}
    </div>

    {#if loading && !data}
        <div class="cm-msg">Loading climate indices…</div>
    {:else if error && !data}
        <div class="cm-msg cm-msg--error">
            Could not load the data.<br />
            <small>{error}</small>
            <button class="linkbtn" on:click={() => load(false)}>Retry</button>
        </div>
    {/if}

    {#if mapUnavailable}
        <div class="cm-msg">Map overlay unavailable. <button class="linkbtn" on:click={attachMap}>Retry map</button></div>
    {/if}

    {#if data}
        <div class="status size-xs">
            <span>Data built {data.generated.replace('T', ' ').replace('Z', '')} UTC · {sinceText}</span>
            <button class="linkbtn" on:click={() => load(true)} disabled={loading} title="Check for newer data">
                {loading ? 'Checking…' : 'Refresh'}
            </button>
        </div>

        <div class="tabs">
            {#each TABS as t}
                <button class="tabs__btn" class:tabs__btn--on={tab === t.id} on:click={() => setTab(t.id)}>{t.label}</button>
            {/each}
        </div>

        {#if tab === 'enso'}
            {@const roni = officialLatest(data, 'roni')}
            {@const oni = officialLatest(data, 'oni')}
            {@const icen = officialLatest(data, 'icen')}
            {@const rel = byId.roni ? headline(byId.roni) : null}
            {@const ph = phaseOf(MODE_BY_ID.roni, roni.v)}
            <button class="hero hero--{ph}" class:hero--sel={selectedId === 'roni'} on:click={() => select('roni')}>
                <div class="hero__main">
                    <div class="size-xs muted">Official ENSO index · RONI {roni.when ? `(${seasonOf(roni.when)})` : ''}</div>
                    <div class="hero__val">{fmt(roni.v)}<small>°C</small></div>
                    <div>
                        {phaseLabel(MODE_BY_ID.roni, roni.v)}
                        {#if strengthOf(MODE_BY_ID.roni, roni.v)}<span class="muted">({strengthOf(MODE_BY_ID.roni, roni.v)})</span>{/if}
                    </div>
                </div>
                <div class="hero__side size-xs">
                    <div>ONI {oni.when ? `(${seasonOf(oni.when)})` : ''} <b>{fmt(oni.v)}</b></div>
                    {#if rel}<div>Rel. Niño 3.4, {rel.source} <b>{fmt(rel.v)}</b></div>{/if}
                    <div>ICEN (Peru) {icen.when ? formatMonth(icen.when) : ''} <b>{fmt(icen.v)}</b></div>
                </div>
            </button>

            <table class="readings size-xs">
                <thead>
                    <tr>
                        <th />
                        <th title="NOAA OISST v2.1, mean of the last 7 days">OISST<br /><small>7-day</small></th>
                        <th title="NCEP CDAS SST analysis, latest day (runs cooler than OISST)">CDAS<br /><small>latest</small></th>
                        <th title="NOAA CPC weekly OISST">CPC<br /><small>week</small></th>
                        <th title="NOAA CPC monthly OISST">CPC<br /><small>month</small></th>
                        <th title="NOAA ERSSTv6 monthly (ONI / RONI basis)">ERSSTv6<br /><small>month</small></th>
                    </tr>
                </thead>
                <tbody>
                    {#each readings as r}
                        <tr class:sel={selectedId === READING_MODE[r.key]} on:click={() => select(READING_MODE[r.key])}>
                            <th>{r.name}</th>
                            {#each [r.oisst, r.cdas, r.cpcWeek, r.cpcMonth, r.ersst] as c}
                                <td
                                    class="v v--{phaseOf(MODE_BY_ID[READING_MODE[r.key]], c.v)}"
                                    title={c.when ? (c.when.length > 7 ? formatDay(c.when) : formatMonth(c.when)) : 'not available'}
                                >
                                    {fmt(c.v, 1)}
                                </td>
                            {/each}
                        </tr>
                    {/each}
                </tbody>
            </table>
            <div class="note size-xxs">
                Dates: OISST to {lastDate(data.daily?.oisst?.dates)} · CDAS to {lastDate(data.daily?.cdas?.dates)} · CPC
                week {lastDate(data.weekly?.abs?.dates)}. Anomalies vs 1991–2020. CDAS runs ~0.5 °C cooler than OISST in the
                east Pacific. Click a row for its graph.
            </div>
        {/if}
        {#if tab !== 'enso' || sections.some(sec => sec.title)}
            {#each sections.filter(sec => tab !== 'enso' || sec.title) as sec}
                {#if sec.title}<div class="section size-xs">{sec.title}</div>{/if}
                <div class="grid">
                    {#each sec.items as s (s.mode.id)}
                        {@const h = headline(s)}
                        {@const ph = phaseOf(s.mode, h.v)}
                        <button
                            class="osc osc--{ph}"
                            class:osc--sel={selectedId === s.mode.id}
                            class:osc--na={h.v === null}
                            on:click={() => select(s.mode.id)}
                            title="{s.mode.name}{h.label ? ` · ${h.source} ${h.label}` : ''}"
                        >
                            <div class="osc__name">{s.mode.short}</div>
                            <div class="osc__val">{s.mode.view === 'eli' && h.v !== null ? eliLongitude() : fmtMode(s.mode, h.v, Math.abs(h.v || 0) >= 10 ? 0 : s.mode.id === 'pmm' ? 1 : 2)}</div>
                            <div class="osc__trend">{trend(s) || ' '}</div>
                        </button>
                    {/each}
                </div>
            {/each}
        {/if}

        {#if tab !== 'atmos'}
            <div class="mapopts size-s">
                <label><input type="checkbox" bind:checked={mapVisible} /> On map</label>
                <select aria-label="Overlay data source" bind:value={mapSource} disabled={!mapVisible}>
                    {#each MAP_SOURCES as ms}
                        <option value={ms.id}>{ms.label}</option>
                    {/each}
                </select>
                {#if mapSource === 'forecast' && data.seasonal}
                    <select aria-label="Overlay forecast month" bind:value={mapStep} disabled={!mapVisible}>
                        {#each data.seasonal.months as m, i}
                            <option value={i}>{formatMonth(m)}</option>
                        {/each}
                    </select>
                {/if}
                <button class="linkbtn" on:click={showSstLayer} title="Switch Windy's layer to sea temperature">SST layer</button>
            </div>
            {#if mapVisible}
                <div class="mapinfo size-xs muted">
                    <div>{mapSourceInfo(data, mapSource, mapStep) ?? 'No overlay data for the selected source.'}</div>
                    <div>Box colors show regional SST anomalies. Windy’s base layer has its own source and valid time.</div>
                    <div>Select a map label to see the dates for its values.</div>
                </div>
                <div class="layers size-xs">
                    {#each MAP_LAYERS as l}
                        <label><input type="checkbox" bind:checked={mapLayers[l.id]} /> {l.label}</label>
                    {/each}
                </div>
            {/if}
        {/if}

        <!-- graph of the selected mode -->
        {#if selected}
            {@const s = selected}
            {@const m = s.mode}
            <div class="detail">
                <div class="detail__head">
                    <div>
                        <div class="size-l">{m.name}</div>
                        <div class="size-xs muted">
                            {#if s.latest}
                                Latest {s.freq === 'monthly' ? formatMonth(s.latest.label) : formatDay(s.latest.label)}:
                                <b>{fmtMode(m, s.latest.v)} {m.unit}</b> · {phaseLabel(m, s.latest.v)}
                            {/if}
                            {#if s.latestWeek} · OISST 7-day {fmt(s.latestWeek.v)}{/if}
                            {#if s.latestCdas} · CDAS {formatDay(s.latestCdas.label)} {fmt(s.latestCdas.v)}{/if}
                        </div>
                    </div>
                    <button class="detail__close" on:click={() => (selectedId = null)} title="Close graph">×</button>
                </div>

                {#if data && mapVisible && tab !== 'atmos' && m.map && mapLayers[m.map.layer]}
                    <div class="mapinfo size-xs muted">
                        {#each mapReadings(data, m, mapSource, mapStep).readings as reading}
                            <div>Map · {reading.name} {fmt(reading.v)}{reading.v !== null ? ' °C' : ''} · {reading.when}</div>
                        {/each}
                    </div>
                {/if}

                {#if m.mjo && !mjo}
                    <div class="cm-msg size-s">MJO data could not be loaded from the MJO plugin's feed.</div>
                {:else if m.view === 'eli'}
                    <EliPanel eli={data.eli} />
                {:else if m.view === 'section'}
                    <SectionView />
                {:else if s.heat}
                    {#each s.heat as h (h.name)}
                        <Heatmap spec={h} />
                    {:else}
                        <div class="cm-msg size-s">No data for this diagnostic in the current data file.</div>
                    {/each}
                {:else}
                    <div class="hist size-xs">
                        History
                        {#each historyChoices(s) as hc}
                            <button class="chip" class:chip--on={historyFor(s) === hc.days} on:click={() => setHistory(s, hc.days)}
                                >{hc.label}</button
                            >
                        {/each}
                        {#if m.mjo && mjo?.forecasts?.ecmwf}
                            <span class="hist__sep">· Model</span>
                            {#each ['gefs', 'ecmwf'] as mk}
                                <button
                                    class="chip"
                                    class:chip--on={mjoModel === mk}
                                    on:click={() => (mjoModel = mk === 'ecmwf' ? 'ecmwf' : 'gefs')}
                                >
                                    {mk === 'ecmwf' ? 'ECMWF' : 'GEFS'}
                                </button>
                            {/each}
                        {/if}
                    </div>

                    <Chart
                        series={s}
                        historyDays={historyFor(s)}
                        {showMembers}
                        {showSpread}
                        {showMean}
                        showModels={showModels && s.freq === 'monthly'}
                        showOfficial={showOfficial && s.overlays.length > 0}
                        showDaily={showDaily && s.daily.length > 0}
                        markerTime={s.freq === 'daily' && syncTimeline ? timestamp : null}
                        selectedStep={step}
                        on:select={e => selectStep(e.detail)}
                    />
                {/if}

                {#if s.forecast && step !== null && s.forecast.labels[step]}
                    {@const fc = s.forecast}
                    {@const sh = memberShares(m, fc.members, step)}
                    {@const day = s.freq === 'daily' ? forecastDay(fc, step) : null}
                    <div class="probs">
                        <div class="probs__title size-xs">
                            {s.freq === 'monthly' ? formatMonth(fc.labels[step]) : formatDay(fc.labels[step])}
                            {#if s.freq === 'monthly'}(lead {step}){:else if day !== null}(day +{day}){/if}
                            · {stepValues(fc.members, step).length} valid
                            {fc.model} members · mean <b>{fmtMode(s.mode, fc.mean[step])}</b>
                        </div>
                        {#if m.pos || m.neg}
                            <div class="probs__bar">
                                <div class="probs__neg" style:width="{sh.neg * 100}%">{#if sh.neg >= 0.12}{Math.round(sh.neg * 100)}%{/if}</div>
                                <div class="probs__neu" style:width="{sh.neutral * 100}%">
                                    {#if sh.neutral >= 0.12}{Math.round(sh.neutral * 100)}%{/if}
                                </div>
                                <div class="probs__pos" style:width="{sh.pos * 100}%">{#if sh.pos >= 0.12}{Math.round(sh.pos * 100)}%{/if}</div>
                            </div>
                            <div class="probs__legend size-xxs">
                                <span class="n">{m.neg}</span><span>{m.neutral}</span><span class="p">{m.pos}</span>
                            </div>
                        {/if}
                        <div class="steps">
                            <button class="day__btn" on:click={() => selectStep((step ?? 0) - 1)} disabled={step <= 0}>‹</button>
                            <input type="range" min="0" max={fc.labels.length - 1} value={step} on:input={e => selectStep(+e.currentTarget.value)} />
                            <button class="day__btn" on:click={() => selectStep((step ?? 0) + 1)} disabled={step >= fc.labels.length - 1}
                                >›</button
                            >
                        </div>
                    </div>
                {/if}

                {#if !s.heat && !m.view}
                <div class="opts size-s">
                    {#if s.forecast}
                        <label><input type="checkbox" bind:checked={showMean} /> Ensemble mean</label>
                        <label><input type="checkbox" bind:checked={showMembers} /> Members</label>
                        <label><input type="checkbox" bind:checked={showSpread} /> 10–90 % spread</label>
                    {/if}
                    {#if s.freq === 'monthly' && s.models.length}
                        <label><input type="checkbox" bind:checked={showModels} /> NMME models</label>
                    {/if}
                    {#if s.daily.length}
                        <label><input type="checkbox" bind:checked={showDaily} /> Daily OISST / CDAS</label>
                    {/if}
                    {#if s.overlays.length}
                        <label><input type="checkbox" bind:checked={showOfficial} /> Official / reference</label>
                    {/if}
                    {#if s.freq === 'daily'}
                        <label><input type="checkbox" bind:checked={syncTimeline} /> Windy timeline</label>
                    {/if}
                </div>

                <div class="cm-legend size-xs">
                    <span><i style:background="#fff" /> {s.freq === 'monthly' && !m.primaryOfficial ? 'ERSSTv6 monthly' : 'observed'}</span>
                    {#if showDaily}
                        {#each s.daily as ln}<span><i style:background={ln.color} /> {ln.name}</span>{/each}
                    {/if}
                    {#if s.forecast && showMean}
                        <span><i style:background="#ffd166" /> ensemble mean</span>
                    {/if}
                    {#if s.forecast && (showMembers || showSpread)}
                        <span><i style:background="#ff9f43" style:opacity="0.6" />
                            {showMembers && showSpread ? 'members / spread' : showMembers ? 'members' : '10–90 % spread'}
                        </span>
                    {/if}
                    {#if showOfficial}
                        {#each s.overlays as ln}<span><i class="cm-dash" style:border-color={ln.color} /> {ln.name}</span>{/each}
                    {/if}
                    {#if s.freq === 'monthly' && showModels}
                        {#each s.models.filter(md => md.values.some(v => v !== null)) as md, i}
                            <span><i class="cm-dash" style:border-color={MODEL_COLORS[i % MODEL_COLORS.length]} /> {md.name}</span>
                        {/each}
                    {/if}
                    {#if s.freq === 'daily' && syncTimeline}<span><i style:background="#36e0ff" /> Windy time</span>{/if}
                </div>
                {/if}

                {#if m.mjo}
                    <button class="linkbtn" on:click={() => bcast.emit('rqstOpen', 'windy-plugin-mjo')}>Open the MJO plugin</button>
                {/if}

                <div class="desc size-xs">{m.description}</div>

                <div class="foot size-xxs">
                    {s.heat || m.view ? "Data" : "Observed"}: {s.obsSource}{#if s.daily.length}; daily: NOAA OISST v2.1 and NCEP CDAS SST{/if}.
                    {#if s.forecast}
                        Forecast: {s.forecast.model}, {s.forecast.members.length} members, init {s.forecast.init.replace('T', ' ')}
                        ({s.forecast.source}).
                    {/if}
                    {validationNote(m.id)}
                    {#if s.forecast}Click the graph to pick a forecast {s.freq === 'monthly' ? 'month' : 'day'}.{/if}
                </div>

                {#key m.id}
                    <Notes bind:open={notesOpen} series={s} ctx={notesCtx} title={m.id === 'roni' ? 'ENSO behaviour' : `${m.short} behaviour`} />
                {/key}
            </div>
        {:else}
            <div class="hint size-s">
                {tab === 'enso' ? 'Click the RONI card or a table row' : 'Click a mode'} to show its graph with the observed record,
                official series and ensemble forecast.
            </div>
            {#if tab === 'enso' && byId.roni}
                <Notes bind:open={notesOpen} series={byId.roni} ctx={notesCtx} title="ENSO behaviour" />
            {:else if expertList.length}
                <Disclosure title="Expert commentary" bind:open={notesOpen}>
                    <div class="size-xxs muted">Latest published discussion of these modes. Click a name for its graph and notes.</div>
                    {#each expertList as row (row.s.mode.id)}
                        <button class="experts__mode" on:click={() => select(row.s.mode.id)}>{row.s.mode.name}</button>
                        {#each row.items as n (n.id)}<ExpertBlock note={n} compact />{/each}
                    {/each}
                </Disclosure>
            {/if}
        {/if}
    {/if}

    <details class="settings size-xs">
        <summary>Data source</summary>
        <input type="text" bind:value={urlInput} placeholder="https://…/modes.json" />
        <div class="settings__row">
            <button class="button button--variant-orange size-xs" on:click={saveUrl}>Save &amp; reload</button>
            <button class="button size-xs" on:click={resetUrl}>Default</button>
        </div>
        {#if loadedFrom}<div class="muted">Loaded from {loadedFrom}</div>{/if}
        {#if error && data}<div class="cm-msg--error">Last refresh failed: {error}</div>{/if}
    </details>
</section>

<script lang="ts">
    import bcast from '@windy/broadcast';
    import store from '@windy/store';
    import { onDestroy, onMount } from 'svelte';

    import Chart from './Chart.svelte';
    import { ModesMapLayer } from './mapLayer';
    import { MAP_SOURCES, mapReadings, mapSourceInfo } from './mapOverlay';
    import {
        MAP_LAYERS,
        MODES,
        MODE_BY_ID,
        dayTimestamp,
        ensoReadings,
        fmt,
        forecastDay,
        stepValues,
        formatDay,
        formatMonth,
        getDataUrl,
        headline,
        isoDay,
        loadMjoData,
        eliNow,
        loadModesData,
        memberShares,
        officialLatest,
        phaseLabel,
        phaseOf,
        seriesFor,
        setDataUrl,
        strengthOf,
        fmtMode,
    } from './modes';
    import config from './pluginConfig';
    import Disclosure from './Disclosure.svelte';
    import ExpertBlock from './ExpertBlock.svelte';
    import Heatmap from './Heatmap.svelte';
    import SectionView from './SectionView.svelte';
    import EliPanel from './EliPanel.svelte';
    import Notes from './Notes.svelte';
    import { expertNotesFor } from './modeNotes';
    import type { NotesContext } from './modeNotes';

    import type { MapSource } from './mapOverlay';
    import type { Group, MapLayerId, MjoData, MjoModelKey, ModeSeries, ModesData } from './modes';

    const { title } = config;
    const MODEL_COLORS = ['#c792ea', '#7fdbca', '#f78c6c', '#82aaff', '#c3e88d', '#ffcb6b', '#ff5370'];
    const TABS: { id: Group; label: string }[] = [
        { id: 'enso', label: 'ENSO' },
        { id: 'ocean', label: 'Ocean modes' },
        { id: 'atmos', label: 'Atmosphere' },
    ];
    const READING_MODE: Record<string, string> = {
        nino12: 'nino12',
        nino3: 'nino3',
        nino34: 'nino34',
        nino4: 'nino4',
        rnino34: 'roni',
    };
    /** refresh while open, and on opening when older than this */
    const REFRESH_MS = 15 * 60 * 1000;
    const STALE_MS = 10 * 60 * 1000;

    let data: ModesData | null = null;
    let mjo: MjoData | null = null;
    let loading = true;
    let error: string | null = null;
    let loadedFrom: string | null = null;
    let loadedAt = 0;
    let now = Date.now();
    let urlInput = getDataUrl();

    let tab: Group = 'enso';
    let selectedId: string | null = null;
    let step: number | null = null;

    let showMembers = true;
    let showSpread = true;
    let showMean = true;
    let showModels = true;
    let showOfficial = true;
    let showDaily = true;
    let syncTimeline = true;
    let mjoModel: MjoModelKey = 'gefs';
    let history: Record<string, number> = { monthly: 365, daily: 90 };

    let notesOpen = true;
    let mapVisible = true;
    let mapSource: MapSource = 'week';
    let mapStep = 1;
    let mapLayers: Record<MapLayerId, boolean> = { enso: true, tropical: true, coastal: true, dipoles: false };

    let timestamp: number = store.get('timestamp');
    let layer: ModesMapLayer | null = null;
    let mounted = false;
    let waitingForMap = false;
    let mapUnavailable = false;
    let timestampListener: number | null = null;
    let refreshTimer: ReturnType<typeof setInterval> | null = null;
    let fitTimers: ReturnType<typeof setTimeout>[] = [];
    let sectionEl: HTMLElement;

    // Windy can mount the pane before its map is initialised (e.g. when opened directly
    // from a plugin URL at start-up): wait for it, then attach.
    function attachMap() {
        if (!mounted || layer) {
            return;
        }
        const mapApi = (
            window as unknown as {
                W?: { map?: { map?: unknown; whenMapInitialized?: (cb: () => void) => void } };
            }
        ).W?.map;
        if (!mapApi?.map && mapApi?.whenMapInitialized && !waitingForMap) {
            waitingForMap = true;
            mapApi.whenMapInitialized(() => {
                waitingForMap = false;
                attachMap();
            });
            return;
        }
        try {
            layer = new ModesMapLayer(id => {
                if (selectedId !== id) {
                    select(id);
                }
            });
            mapUnavailable = false;
        } catch (err) {
            mapUnavailable = !waitingForMap;
            console.warn('windy-plugin-climate-modes: map unavailable', err);
        }
    }

    /**
     * Windy's desktop pane can extend below the visible window, which makes the end of the
     * panel unreachable. Keep this scroll container ending at the visible bottom instead.
     */
    function fitToViewport() {
        if (!sectionEl) {
            return;
        }
        const top = sectionEl.getBoundingClientRect().top;
        const h = Math.round(window.innerHeight - Math.max(0, top));
        if (h > 200) {
            sectionEl.style.bottom = 'auto';
            sectionEl.style.height = `${h}px`;
        }
    }

    $: all = data ? MODES.map(m => seriesFor(data!, m, mjo, mjoModel)) : [];
    $: byId = Object.fromEntries(all.map(s => [s.mode.id, s])) as Record<string, ModeSeries>;
    $: selected = (selectedId && byId[selectedId]) || null;
    $: readings = data ? ensoReadings(data) : [];
    $: sections = groupSections(all, tab);
    $: notesCtx = { data, byId, mjo } as NotesContext;
    $: expertList = data
        ? sections
              .flatMap(sec => sec.items)
              .map(sm => ({ s: sm, items: expertNotesFor(sm.mode.id, notesCtx) }))
              .filter(row => row.items.length)
        : [];
    $: sinceText = loadedAt ? `checked ${Math.max(0, Math.round((now - loadedAt) / 60000))} min ago` : '';

    $: if (layer) {
        layer.render(data, {
            visible: mapVisible && tab !== 'atmos',
            layers: mapLayers,
            selected: selectedId,
            source: mapSource,
            step: mapStep,
        });
    }

    function groupSections(list: ModeSeries[], g: Group) {
        const items = list.filter(s => s.mode.group === g);
        const out: { title: string; items: ModeSeries[] }[] = [];
        for (const s of items) {
            const t = s.mode.section || '';
            let sec = out.find(x => x.title === t);
            if (!sec) {
                sec = { title: t, items: [] };
                out.push(sec);
            }
            sec.items.push(s);
        }
        return out;
    }

    const lastDate = (dates: string[] | undefined) => (dates && dates.length ? formatDay(dates[dates.length - 1]) : '–');

    /** "2026-10" (centre month of a 3-month season) -> "SON 2026" */
    function seasonOf(ym: string): string {
        const m = +ym.slice(5, 7);
        const letters = 'JFMAMJJASOND';
        const s = [m - 2, m - 1, m].map(k => letters[(k + 12) % 12]).join('');
        return `${s} ${ym.slice(0, 4)}`;
    }

    function historyChoices(s: ModeSeries) {
        return s.freq === 'monthly'
            ? [
                  { label: '1 yr', days: 365 },
                  { label: '2 yr', days: 730 },
                  { label: '5 yr', days: 1800 },
              ]
            : [
                  { label: '30 d', days: 30 },
                  { label: '90 d', days: 90 },
                  { label: '180 d', days: 178 },
              ];
    }

    const historyFor = (s: ModeSeries) => history[s.freq];

    function setHistory(s: ModeSeries, days: number) {
        history = { ...history, [s.freq]: days };
    }

    /** "→ +1.2 Mar" style outlook from the ensemble mean */
    function eliLongitude(): string {
        const lon = eliNow(data?.eli)?.lon ?? null;
        return lon === null ? '–' : lon <= 180 ? `${Math.round(lon)}°E` : `${Math.round(360 - lon)}°W`;
    }

    function trend(s: ModeSeries): string {
        if (s.mode.view === 'eli' && s.latest) {
            return `${Math.abs(s.latest.v).toFixed(0)}° ${s.latest.v >= 0 ? 'east' : 'west'}`;
        }
        const fc = s.forecast;
        if (!fc || !fc.mean.length) {
            return '';
        }
        const k = s.freq === 'monthly' ? Math.min(3, fc.mean.length - 1) : Math.min(7, fc.mean.length - 1);
        const v = fc.mean[k];
        if (v === null) {
            return '';
        }
        const when =
            s.freq === 'monthly'
                ? new Date(`${fc.labels[k]}-15T00:00:00Z`).toLocaleDateString(undefined, { month: 'short', timeZone: 'UTC' })
                : `d+${k}`;
        return `→ ${fmtMode(s.mode, v, Math.abs(v) >= 10 ? 0 : 1)} ${when}`;
    }

    function validationNote(id: string): string {
        const v = data?.validation;
        if (!v) {
            return '';
        }
        const note: Record<string, string> = {
            roni: v.rnino34_vs_roni ? `Computed relative Niño 3.4 vs CPC RONI 1982–2025: r = ${v.rnino34_vs_roni}.` : '',
            nino34: v.nino34_vs_oni ? `Monthly Niño 3.4 vs CPC ONI 1982–2025: r = ${v.nino34_vs_oni}.` : '',
            iod: v.dmi_vs_hadisst ? `DMI vs HadISST DMI 1982–2025: r = ${v.dmi_vs_hadisst}.` : '',
            pdo: v.pdo_vs_ncei ? `PDO vs NCEI PDO 1950–2026: r = ${v.pdo_vs_ncei}.` : '',
            pmm: v.pmm_vs_vimont ? `PMM vs Chiang & Vimont 1950–2026: r = ${v.pmm_vs_vimont}.` : '',
            ipo: v.tpi_vs_psl ? `TPI vs NOAA PSL 1950–2025: r = ${v.tpi_vs_psl}.` : '',
            amo: v.amo_vs_psl ? `vs PSL (Enfield) AMO 1950–2023: r = ${v.amo_vs_psl}.` : '',
            aam: v.aam_vs_nasa
                ? `GEFS analyses vs NASA AAM, last ${v.aam_n_nasa} days: r = ${v.aam_vs_nasa}, mean difference ${v.aam_bias_nasa}.`
                : '',
        };
        return note[id] || '';
    }

    function setTab(t: Group) {
        tab = t;
        if (selectedId && MODE_BY_ID[selectedId].group !== t) {
            selectedId = null;
        }
    }

    function select(id: string) {
        if (selectedId === id) {
            selectedId = null;
            return;
        }
        selectedId = id;
        tab = MODE_BY_ID[id].group;
        const s = byId[id];
        const n = s?.forecast?.labels.length || 0;
        step = n ? Math.min(s.freq === 'monthly' ? 3 : 7, n - 1) : null;
        if (s?.freq === 'daily' && syncTimeline && s.forecast) {
            // follow Windy's timeline only when it has been moved past today
            const i = s.forecast.labels.indexOf(isoDay(timestamp));
            if (i > 0) {
                step = i;
            }
        }
    }

    function selectStep(i: number) {
        const s = selected;
        if (!s?.forecast) {
            return;
        }
        step = Math.max(0, Math.min(s.forecast.labels.length - 1, i));
        if (s.freq === 'monthly') {
            if (s.mode.map) {
                mapSource = 'forecast';
                mapStep = step;
            }
        } else if (syncTimeline) {
            const day = s.forecast.labels[step];
            if (day >= isoDay(Date.now())) {
                store.set('timestamp', dayTimestamp(day));
            }
        }
    }

    function onTimestamp(ts: number) {
        timestamp = ts;
        const s = selected;
        if (!syncTimeline || !s || s.freq !== 'daily' || !s.forecast) {
            return;
        }
        const i = s.forecast.labels.indexOf(isoDay(ts));
        if (i >= 0 && i !== step) {
            step = i;
        }
    }

    function showSstLayer() {
        try {
            store.set('overlay', 'sst');
        } catch (e) {
            console.error('windy-plugin-climate-modes: cannot switch overlay', e);
        }
    }

    /** quiet: keep showing the current data while checking for newer data */
    async function load(quiet = false) {
        loading = true;
        if (!quiet) {
            error = null;
        }
        try {
            const [res, mjoData] = await Promise.all([loadModesData(), loadMjoData()]);
            data = res.data;
            mjo = mjoData || mjo;
            loadedFrom = res.url;
            loadedAt = Date.now();
            error = null;
            if (!data.daily?.oisst && mapSource === 'week') {
                mapSource = 'month';
            }
            attachMap();
        } catch (e) {
            error = (e as Error).message;
        } finally {
            loading = false;
            now = Date.now();
        }
    }

    function saveUrl() {
        setDataUrl(urlInput.trim() || null);
        load();
    }

    function resetUrl() {
        setDataUrl(null);
        urlInput = getDataUrl();
        load();
    }

    /** Opening the plugin, optionally with a mode: { mode: 'roni' } */
    export const onopen = (params: unknown) => {
        attachMap();
        fitTimers.push(setTimeout(fitToViewport, 600));
        const id = (params as { mode?: string } | undefined)?.mode;
        if (id && MODE_BY_ID[id] && data) {
            select(id);
        }
        if (!loading && (!data || Date.now() - loadedAt > STALE_MS)) {
            load(!!data);
        }
    };

    onMount(() => {
        mounted = true;
        attachMap();
        timestampListener = store.on('timestamp', onTimestamp);
        window.addEventListener('resize', fitToViewport);
        // the pane slides in: measure again once it has settled
        [0, 300, 800, 2000].forEach(ms => fitTimers.push(setTimeout(fitToViewport, ms)));
        refreshTimer = setInterval(() => {
            now = Date.now();
            if (!loading && Date.now() - loadedAt > REFRESH_MS) {
                load(true);
            }
        }, 60000);
        load();
    });

    onDestroy(() => {
        mounted = false;
        if (timestampListener !== null) {
            store.off(timestampListener);
        }
        if (refreshTimer) {
            clearInterval(refreshTimer);
        }
        fitTimers.forEach(clearTimeout);
        fitTimers = [];
        window.removeEventListener('resize', fitToViewport);
        layer?.destroy();
        layer = null;
    });
</script>

<style lang="less">
    @pos: #ff6b4a;
    @neg: #4aa3ff;

    .cm {
        .muted {
            opacity: 0.65;
        }
        button:disabled {
            opacity: 0.3;
        }
    }
    .cm-msg {
        padding: 12px 0;
        &--error {
            color: #ff8a80;
            small {
                display: block;
                margin: 4px 0;
                opacity: 0.8;
                word-break: break-all;
            }
        }
    }
    .status {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 6px;
        margin-bottom: 8px;
        opacity: 0.75;
    }
    .tabs {
        display: flex;
        gap: 4px;
        margin-bottom: 10px;
        &__btn {
            flex: 1;
            padding: 6px 0;
            border: 1px solid rgba(255, 255, 255, 0.25);
            border-radius: 4px;
            background: transparent;
            color: inherit;
            cursor: pointer;
            &--on {
                background: rgba(255, 255, 255, 0.16);
                border-color: rgba(255, 255, 255, 0.6);
                font-weight: bold;
            }
        }
    }
    .hero {
        display: flex;
        justify-content: space-between;
        gap: 10px;
        width: 100%;
        padding: 8px 10px;
        border: 1px solid rgba(255, 255, 255, 0.2);
        border-left: 4px solid #9aa3ad;
        border-radius: 4px;
        background: rgba(255, 255, 255, 0.04);
        color: inherit;
        text-align: left;
        cursor: pointer;
        &--pos {
            border-left-color: @pos;
        }
        &--neg {
            border-left-color: @neg;
        }
        &--sel {
            background: rgba(255, 255, 255, 0.12);
        }
        &__val {
            font-size: 26px;
            font-weight: bold;
            line-height: 1.15;
            small {
                font-size: 12px;
                font-weight: normal;
                margin-left: 2px;
            }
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
    .readings {
        width: 100%;
        margin: 8px 0 4px;
        border-collapse: collapse;
        th,
        td {
            padding: 3px 4px;
            text-align: right;
        }
        thead th {
            font-weight: normal;
            opacity: 0.7;
            line-height: 1.1;
        }
        tbody th {
            text-align: left;
            font-weight: normal;
        }
        tbody tr {
            cursor: pointer;
            border-top: 1px solid rgba(255, 255, 255, 0.08);
            &:hover,
            &.sel {
                background: rgba(255, 255, 255, 0.08);
            }
        }
        .v {
            font-weight: bold;
            &--pos {
                color: #ff8a70;
            }
            &--neg {
                color: #7fbfff;
            }
        }
    }
    .note {
        opacity: 0.55;
        line-height: 1.45;
        margin-bottom: 4px;
    }
    .section {
        margin: 8px 0 4px;
        opacity: 0.7;
        text-transform: uppercase;
        letter-spacing: 0.5px;
    }
    .grid {
        display: grid;
        grid-template-columns: repeat(4, 1fr);
        gap: 5px;
    }
    .osc {
        padding: 6px 4px;
        border: 1px solid rgba(255, 255, 255, 0.2);
        border-bottom: 3px solid #9aa3ad;
        border-radius: 4px;
        background: rgba(255, 255, 255, 0.04);
        color: inherit;
        cursor: pointer;
        text-align: center;
        &:hover {
            background: rgba(255, 255, 255, 0.1);
        }
        &--pos {
            border-bottom-color: @pos;
        }
        &--neg {
            border-bottom-color: @neg;
        }
        &--sel {
            background: rgba(255, 255, 255, 0.16);
            border-color: rgba(255, 255, 255, 0.7);
        }
        &--na {
            opacity: 0.45;
        }
        &__name {
            font-weight: bold;
            font-size: 12px;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        &__val {
            font-size: 15px;
            line-height: 1.3;
        }
        &--pos &__val {
            color: #ff8a70;
        }
        &--neg &__val {
            color: #7fbfff;
        }
        &__trend {
            font-size: 9px;
            opacity: 0.65;
            white-space: nowrap;
        }
    }
    .mapopts {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px 10px;
        margin: 10px 0 2px;
        label {
            cursor: pointer;
            white-space: nowrap;
        }
        select {
            max-width: 200px;
        }
    }
    .mapinfo {
        margin: 4px 0 6px;
    }
    .layers {
        display: flex;
        flex-wrap: wrap;
        gap: 2px 12px;
        margin-bottom: 4px;
        opacity: 0.85;
        label {
            cursor: pointer;
            white-space: nowrap;
        }
    }
    .linkbtn {
        padding: 2px 8px;
        border: 1px solid rgba(255, 255, 255, 0.3);
        border-radius: 10px;
        background: transparent;
        color: inherit;
        font-size: 11px;
        cursor: pointer;
    }
    .hint {
        margin: 12px 0;
        padding: 8px 10px;
        border-left: 3px solid rgba(255, 255, 255, 0.3);
        background: rgba(255, 255, 255, 0.04);
        opacity: 0.8;
        line-height: 1.5;
    }
    .detail {
        margin-top: 10px;
        padding-top: 8px;
        border-top: 1px solid rgba(255, 255, 255, 0.15);
        &__head {
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
            gap: 8px;
            margin-bottom: 4px;
            line-height: 1.45;
        }
        &__close {
            width: 26px;
            height: 26px;
            flex: 0 0 26px;
            border: 1px solid rgba(255, 255, 255, 0.3);
            border-radius: 4px;
            background: transparent;
            color: inherit;
            font-size: 16px;
            line-height: 22px;
            cursor: pointer;
        }
    }
    .hist {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px;
        margin: 4px 0 6px;
        opacity: 0.85;
        &__sep {
            margin-left: 6px;
            opacity: 0.7;
        }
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
    }
    .probs {
        margin: 8px 0;
        &__title {
            margin-bottom: 3px;
        }
        &__bar {
            display: flex;
            height: 18px;
            border-radius: 3px;
            overflow: hidden;
            background: rgba(255, 255, 255, 0.08);
            font-size: 10px;
            line-height: 18px;
            text-align: center;
            color: #10151c;
            font-weight: bold;
        }
        &__neg {
            background: @neg;
        }
        &__neu {
            background: #c9d1da;
        }
        &__pos {
            background: @pos;
        }
        &__legend {
            display: flex;
            justify-content: space-between;
            margin-top: 2px;
            opacity: 0.8;
            .n {
                color: #7fbfff;
            }
            .p {
                color: #ff8a70;
            }
        }
    }
    .steps {
        display: flex;
        align-items: center;
        gap: 6px;
        margin-top: 4px;
        input {
            flex: 1;
        }
    }
    .day__btn {
        width: 26px;
        height: 24px;
        border: 1px solid rgba(255, 255, 255, 0.3);
        border-radius: 4px;
        background: transparent;
        color: inherit;
        font-size: 16px;
        line-height: 20px;
        cursor: pointer;
    }
    .opts {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 4px 10px;
        margin: 8px 0;
        label {
            cursor: pointer;
            white-space: nowrap;
        }
    }
    .cm-legend {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 12px;
        margin: 6px 0;
        background: transparent;
        color: inherit;
        span {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            max-width: 100%;
            overflow-wrap: anywhere;
        }
        i {
            flex: none;
            width: 10px;
            height: 10px;
            border-radius: 2px;
            box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.25);
            &.cm-dash {
                height: 0;
                border-top: 2px dashed;
                border-radius: 0;
                box-shadow: none;
            }
        }
    }
    .desc {
        margin: 6px 0;
        line-height: 1.5;
        opacity: 0.8;
    }
    .foot {
        margin-top: 8px;
        line-height: 1.5;
        opacity: 0.55;
    }
    .settings {
        margin-top: 10px;
        summary {
            cursor: pointer;
            opacity: 0.7;
        }
        input {
            width: 100%;
            margin: 6px 0;
        }
        &__row {
            display: flex;
            gap: 6px;
            margin-bottom: 4px;
        }
    }

    /* labels drawn on the main Windy map (outside this component's DOM) */
    :global(.cm-label-icon) {
        background: none;
        border: none;
    }
    :global(.cm-label) {
        display: inline-block;
        position: relative;
        left: 50%;
        transform: translateX(-50%);
        padding: 2px 7px;
        border-radius: 4px;
        border: 1px solid;
        background: rgba(12, 16, 22, 0.85);
        color: #fff;
        font-size: 12px;
        line-height: 1.3;
        text-align: center;
        white-space: nowrap;
        text-shadow: none;
        cursor: pointer;
    }
    :global(.cm-label:hover) {
        background: rgba(40, 48, 60, 0.95);
    }
    :global(.cm-label--sel) {
        box-shadow: 0 0 0 2px #fff;
    }
    :global(.cm-label small) {
        display: block;
        font-size: 10px;
        opacity: 0.85;
    }
    :global(.cm-label .cm-val) {
        font-weight: bold;
    }
    :global(.cm-tag) {
        display: inline-block;
        position: relative;
        left: 50%;
        transform: translateX(-50%);
        padding: 0 5px;
        border: 1px solid;
        border-radius: 3px;
        background: rgba(0, 0, 0, 0.6);
        color: #fff;
        font-size: 10px;
        line-height: 16px;
        white-space: nowrap;
        text-shadow: none;
        cursor: pointer;
    }
    :global(.cm-tag--sel) {
        box-shadow: 0 0 0 2px #fff;
    }
    .experts__mode {
        display: block;
        margin: 12px 0 2px;
        padding: 0;
        border: 0;
        background: none;
        color: #7cc7ff;
        font-size: 13px;
        font-weight: bold;
        cursor: pointer;
        text-align: left;
    }
</style>
