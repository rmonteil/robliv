<script lang="ts">
  import { fly } from 'svelte/transition'
  import { dismissSnackbar, snackbar } from '../lib/snackbar.svelte'
</script>

{#if snackbar.current}
  {@const m = snackbar.current}
  <div class="snackbar" role="status" transition:fly={{ y: 24, duration: 200 }}>
    <span>{m.text}</span>
    {#if m.action}
      <button
        class="text"
        onclick={() => {
          m.onAction?.()
          dismissSnackbar(m.id)
        }}
      >
        {m.action}
      </button>
    {/if}
  </div>
{/if}

<style>
  .snackbar {
    position: fixed;
    z-index: 30;
    left: calc(var(--gutter) + var(--inset-left));
    right: calc(var(--gutter) + var(--inset-right));
    bottom: calc(var(--snackbar-offset, 0px) + var(--inset-bottom) + 16px);
    max-width: 36rem;
    margin: 0 auto;
    min-height: 48px;
    padding: 4px 8px 4px 16px;
    display: flex;
    align-items: center;
    gap: 8px;
    border-radius: var(--md-shape-xs);
    background: var(--md-inverse-surface);
    color: var(--md-inverse-on-surface);
    font: var(--md-body-medium);
    box-shadow: var(--md-elev-3);
    view-transition-name: snackbar;
  }
  span {
    flex: 1;
    padding: 10px 0;
  }
  button {
    color: var(--md-inverse-primary);
  }
</style>
