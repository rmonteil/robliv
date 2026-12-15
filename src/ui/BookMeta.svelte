<script lang="ts">
  import { isOverdue } from '../core/loans'
  import { ME_ID, type Book } from '../core/types'
  import { library, ownerName, seriesOf } from '../lib/store.svelte'

  let { book, hideSeries = false }: { book: Book; hideSeries?: boolean } = $props()
  const series = $derived(seriesOf(book))
  /** Nom du propriétaire, seulement s'il ne s'agit pas de « moi ». */
  const owner = $derived(
    book.ownerId && book.ownerId !== ME_ID && library.owners.length > 1
      ? ownerName(book.ownerId)
      : '',
  )
</script>

{#if book.metaState === 'pending' && !book.title}
  <span class="muted">Recherche des infos…</span>
{:else}
  <span class="muted">
    {book.authors.join(', ') || 'Auteur inconnu'}
    {#if series && !hideSeries}· {series.name}{book.seriesNumber !== undefined
        ? ` ${book.seriesNumber}`
        : ''}{/if}
    {#if owner}· à {owner}{/if}
  </span>
  {#if book.loan}<span class="loan" class:late={isOverdue(book.loan)}>
      · prêté à {book.loan.to}{isOverdue(book.loan) ? ' (en retard)' : ''}
    </span>{/if}
  {#if book.metaState === 'not-found'}<span class="flag">À compléter</span>{/if}
{/if}

<style>
  .muted {
    color: var(--muted);
  }
  .loan {
    color: var(--md-primary);
  }
  .loan.late {
    color: var(--md-error);
  }
  .flag {
    margin-left: 0.4rem;
    font: var(--md-label-medium);
    color: var(--md-primary);
  }
</style>
