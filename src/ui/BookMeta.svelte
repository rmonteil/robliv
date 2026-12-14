<script lang="ts">
  import type { Book } from '../core/types'
  import { seriesOf } from '../lib/store.svelte'

  let { book, hideSeries = false }: { book: Book; hideSeries?: boolean } = $props()
  const series = $derived(seriesOf(book))
</script>

{#if book.metaState === 'pending' && !book.title}
  <span class="muted">Recherche des infos…</span>
{:else}
  <span class="muted">
    {book.authors.join(', ') || 'Auteur inconnu'}
    {#if series && !hideSeries}· {series.name}{book.seriesNumber !== undefined
        ? ` ${book.seriesNumber}`
        : ''}{/if}
  </span>
  {#if book.metaState === 'not-found'}<span class="flag">À compléter</span>{/if}
{/if}

<style>
  .muted {
    color: var(--muted);
  }
  .flag {
    margin-left: 0.4rem;
    font-size: 0.75rem;
    color: var(--accent);
  }
</style>
