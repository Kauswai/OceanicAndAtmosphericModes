<details class="cm-disclosure" bind:open>
    <summary>{title}</summary>
    <slot />
</details>

<script lang="ts">
    export let title: string;
    export let open = true;
</script>

<style lang="less">
    .cm-disclosure {
        margin-top: 14px;
        padding-top: 10px;
        border-top: 1px solid rgba(255, 255, 255, 0.15);
        summary {
            display: flex;
            align-items: center;
            gap: 6px;
            font-size: 15px;
            font-weight: bold;
            cursor: pointer;
            list-style: none;
        }
        summary::-webkit-details-marker {
            display: none;
        }
        summary::before {
            content: '';
            border: 5px solid transparent;
            border-left: 8px solid currentColor;
            transform-origin: 4px center;
        }
        &[open] summary::before {
            transform: rotate(90deg);
        }
    }
</style>
