<script lang="ts">
  import type { Book } from '../core/types'

  let { book }: { book: Book } = $props()
  const series = $derived(book.seriesHints?.[0])
</script>

{#if book.metaState === 'pending' && !book.title}
  <span class="muted">Recherche des infos…</span>
{:else}
  <span class="muted">
    {book.authors.join(', ') || 'Auteur inconnu'}
    {#if series}· {series.name}{series.number !== undefined ? ` ${series.number}` : ''}{/if}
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
