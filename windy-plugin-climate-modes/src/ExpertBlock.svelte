<div class="expert">
    {#if !compact}<h4>Expert discussion · {note.source}</h4>{/if}
    <div class="cpc">
        <div class="cpc__meta">
            {note.title}{#if note.issued}, issued {formatDay(note.issued)}{/if}{#if note.status}{' '}· {note.status}{/if}{#if note.next}{' '}· next
                {formatDay(note.next)}{/if}
            {#if stale}<span class="cpc__stale">· may be outdated</span>{/if}
        </div>
        {#if note.headline && !note.bullets}<div class="cpc__head">{note.headline}</div>{/if}
        {#if note.bullets}
            <ul>
                {#each shown as p}<li>{p}</li>{/each}
            </ul>
        {:else}
            {#each shown as p}<blockquote>{p}</blockquote>{/each}
        {/if}
        {#if note.paragraphs.length > first}
            <span class="more" on:click={() => (expanded = !expanded)}>
                {expanded ? 'Show less' : `More (${note.paragraphs.length - first})…`}
            </span>
        {/if}
        <div class="src">
            Source: <a href={safeUrl(note.url)} target="_blank" rel="noopener noreferrer">{note.source} {note.title}</a> ({note.license})
        </div>
    </div>
</div>

<script lang="ts">
    import { formatDay } from './modes';
    import { isStale } from './modeNotes';
    import { safeUrl } from './safeText';

    import type { ExpertNote } from './modeNotes';

    export let note: ExpertNote;
    /** list view: no heading, fewer lines */
    export let compact = false;

    let expanded = false;

    $: first = note.bullets ? (compact ? 2 : 3) : 1;
    $: shown = expanded ? note.paragraphs : note.paragraphs.slice(0, first);
    $: stale = isStale(note);
</script>

<style lang="less">
    .expert {
        margin-top: 4px;
        font-size: 12px;
        line-height: 1.55;
    }
    h4 {
        margin: 10px 0 4px;
        font-size: 11px;
        text-transform: uppercase;
        letter-spacing: 0.5px;
        opacity: 0.6;
    }
    .cpc {
        padding: 6px 8px;
        border-left: 3px solid #7cc7ff;
        background: rgba(124, 199, 255, 0.07);
        blockquote {
            margin: 4px 0;
        }
        ul {
            margin: 4px 0;
            padding-left: 16px;
        }
        li {
            margin-bottom: 2px;
        }
        a {
            color: #7cc7ff;
            text-decoration: underline dotted;
        }
    }
    .cpc__meta {
        font-size: 10px;
        opacity: 0.7;
    }
    .cpc__head {
        margin-top: 2px;
        font-weight: bold;
    }
    .cpc__stale {
        color: #ffb74d;
    }
    .more {
        display: inline-block;
        margin: 2px 0 4px;
        color: #7cc7ff;
        cursor: pointer;
    }
    .src {
        display: block;
        font-size: 10px;
        opacity: 0.75;
    }
</style>
