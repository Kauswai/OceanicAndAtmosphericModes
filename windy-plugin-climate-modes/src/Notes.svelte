<Disclosure {title} bind:open>
    <section class="notes">
        {#if notes.recent.length}
            <h4>{series.freq === 'daily' ? 'Past week' : 'Latest'}</h4>
            <ul>
                {#each notes.recent as line}<li>{line}</li>{/each}
            </ul>
        {/if}

        {#if notes.history.length}
            <h4>Recent history</h4>
            <ul>
                {#each notes.history as line}<li>{line}</li>{/each}
            </ul>
        {/if}

        {#if notes.forecast.length}
            <h4>Forecast</h4>
            <ul>
                {#each notes.forecast as line}<li>{line}</li>{/each}
            </ul>
        {/if}

        {#if notes.reasons.length}
            <h4>Why it may be behaving this way</h4>
            {#each notes.reasons as r}
                <div class="reason">
                    <b>{r.title}.</b>
                    {r.text}
                    <span class="src">
                        {#each r.sources as s, i}
                            {i ? '; ' : ''}<a href={safeUrl(s.url)} target="_blank" rel="noopener noreferrer">{s.label}</a>
                        {/each}
                    </span>
                </div>
            {/each}
        {/if}

        {#each experts as n (n.id)}
            <ExpertBlock note={n} />
        {/each}

        <p class="disclaimer">
            These notes are generated from the data in this panel. Agency excerpts are linked to their original sources.
        </p>
    </section>
</Disclosure>

<script lang="ts">
    import { safeUrl } from './safeText';
    import Disclosure from './Disclosure.svelte';
    import ExpertBlock from './ExpertBlock.svelte';
    import { analyseMode, expertNotesFor } from './modeNotes';

    import type { ModeSeries } from './modes';
    import type { NotesContext } from './modeNotes';

    export let open = true;
    export let series: ModeSeries;
    export let ctx: NotesContext;
    export let title = `${series.mode.short} behaviour`;

    $: notes = analyseMode(series, ctx);
    $: experts = expertNotesFor(series.mode.id, ctx);
</script>

<style lang="less">
    .notes {
        font-size: 12px;
        line-height: 1.55;
        :global(h4) {
            margin: 10px 0 4px;
            font-size: 11px;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            opacity: 0.6;
        }
        ul {
            margin: 0;
            padding-left: 16px;
        }
        li {
            margin-bottom: 3px;
        }
        a {
            color: #7cc7ff;
            text-decoration: underline dotted;
        }
    }
    .reason {
        margin-bottom: 6px;
    }
    .src {
        display: block;
        font-size: 10px;
        opacity: 0.75;
    }
    .disclaimer {
        margin: 10px 0 0;
        font-size: 10px;
        opacity: 0.55;
    }
</style>
