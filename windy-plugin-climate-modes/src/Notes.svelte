<section class="notes">
    <h3 class="notes__title">{title}</h3>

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
                        {i ? '; ' : ''}<a href={s.url} target="_blank" rel="noopener noreferrer">{s.label}</a>
                    {/each}
                </span>
            </div>
        {/each}
    {/if}

    {#each experts as n (n.id)}
        <ExpertBlock note={n} />
    {/each}

    <p class="disclaimer">
        The notes above the expert discussion are generated automatically from the data in this panel; expert discussions are quoted
        unchanged from the issuing agency.
    </p>
</section>

<script lang="ts">
    import ExpertBlock from './ExpertBlock.svelte';
    import { analyseMode, expertNotesFor } from './modeNotes';

    import type { ModeSeries } from './modes';
    import type { NotesContext } from './modeNotes';

    export let series: ModeSeries;
    export let ctx: NotesContext;
    export let title = `${series.mode.short} behaviour`;

    $: notes = analyseMode(series, ctx);
    $: experts = expertNotesFor(series.mode.id, ctx);
</script>

<style lang="less">
    .notes {
        margin-top: 14px;
        padding-top: 10px;
        border-top: 1px solid rgba(255, 255, 255, 0.15);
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
    .notes__title {
        margin: 0;
        font-size: 15px;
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
