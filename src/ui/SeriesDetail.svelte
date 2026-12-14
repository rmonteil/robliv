<script lang="ts">
  import { fold } from '../core/search'
  import { formatRanges, missingNumbers } from '../core/series'
  import type { Series } from '../core/types'
  import { mergeSeries, updateSeries } from '../db/series'
  import { replace } from '../lib/router.svelte'
  import { library } from '../lib/store.svelte'
  import BookMeta from './BookMeta.svelte'
  import Cover from './Cover.svelte'
  import Icon from './Icon.svelte'
  import TopAppBar from './TopAppBar.svelte'
  import BatchBar from './BatchBar.svelte'
  import { tick as haptic } from '../lib/haptics'
  import { longpress } from '../lib/longpress'
  import { Selection } from '../lib/selection.svelte'

  const selection = new Selection()
  function select(e: MouseEvent, bookId: string) {
    if (!selection.active) return
    e.preventDefault()
    haptic()
    selection.toggle(bookId)
  }

  let { id }: { id: string } = $props()
  const series = $derived(library.series.find((s) => s.id === id))
  const books = $derived(
    library.books
      .filter((b) => b.seriesId === id)
      .sort((a, b) => (a.seriesNumber ?? 999) - (b.seriesNumber ?? 999)),
  )
  const missing = $derived(
    missingNumbers(
      books.map((b) => b.seriesNumber),
      series?.totalVolumes,
    ),
  )
  const others = $derived(
    library.series
      .filter((s) => s.id !== id)
      .sort((a, b) => fold(a.name).localeCompare(fold(b.name), 'fr')),
  )
  let mergeTarget = $state('')

  async function merge() {
    if (!mergeTarget) return
    await mergeSeries(id, mergeTarget)
    replace(`/serie/${mergeTarget}`)
  }

  const KINDS: { value: Series['kind']; label: string }[] = [
    { value: undefined, label: '—' },
    { value: 'bd', label: 'BD' },
    { value: 'manga', label: 'Manga' },
    { value: 'roman', label: 'Roman' },
    { value: 'autre', label: 'Autre' },
  ]
</script>

{#if selection.active}
  <BatchBar {selection} all={books.map((b) => b.id)} />
{:else}
  <TopAppBar back title={series?.name ?? ''} />
{/if}

{#if !library.ready}
  <p></p>
{:else if !series}
  <p class="page supporting-text">Cette série n’existe plus.</p>
{:else}
  <section class="page">
    <label class="field">
      <span>Nom de la série</span>
      <input
        value={series.name}
        onchange={(e) => {
          const name = e.currentTarget.value.trim()
          if (name) void updateSeries(id, { name })
        }}
      />
    </label>
    <p class="summary">
      {books.length} tome{books.length > 1 ? 's' : ''} possédé{books.length > 1 ? 's' : ''}
      {#if missing.length}
        · <span class="missing">manque {formatRanges(missing)}</span>
      {:else if books.length > 1}
        · série complète{series.totalVolumes ? '' : ' jusqu’ici'}
      {/if}
    </p>

    <div class="settings">
      <label class="field">
        <span>Type</span>
        <select
          value={series.kind ?? ''}
          onchange={(e) =>
            void updateSeries(id, {
              kind: (e.currentTarget.value || undefined) as Series['kind'],
            })}
        >
          {#each KINDS as k (k.label)}<option value={k.value ?? ''}>{k.label}</option>{/each}
        </select>
      </label>
      <label class="field">
        <span>Nombre total de tomes</span>
        <input
          type="number"
          inputmode="numeric"
          min="1"
          value={series.totalVolumes ?? ''}
          placeholder="inconnu"
          onchange={(e) =>
            void updateSeries(id, { totalVolumes: Number(e.currentTarget.value) || undefined })}
        />
      </label>
    </div>
  </section>

  <ul class="list">
    {#each books as book (book.id)}
      <li>
        <a
          class="list-item ripple"
          class:selected={selection.has(book.id)}
          href="#/livre/{book.id}"
          aria-current={selection.has(book.id) ? 'true' : undefined}
          use:longpress={() => {
            haptic()
            selection.toggle(book.id)
          }}
          onclick={(e) => select(e, book.id)}
        >
          <span class="num">{book.seriesNumber ?? '?'}</span>
          <span class="thumb">
            <Cover {book} size="sm" />
            {#if selection.has(book.id)}<span class="check">
                <Icon name="check-circle" size={24} />
              </span>{/if}
          </span>
          <div class="text">
            <span class="headline">{book.title || book.isbn13}</span>
            <span class="supporting"><BookMeta {book} hideSeries /></span>
          </div>
          {#if book.seriesToConfirm}<span class="trailing flag">À confirmer</span>{/if}
        </a>
      </li>
    {/each}
  </ul>

  {#if others.length}
    <section class="page merge">
      <h2 class="title">Même série qu’une autre ?</h2>
      <div class="merge-row">
        <label class="field grow">
          <span>Fusionner avec</span>
          <select bind:value={mergeTarget}>
            <option value="">Choisir…</option>
            {#each others as s (s.id)}<option value={s.id}>{s.name}</option>{/each}
          </select>
        </label>
        <button class="tonal" onclick={merge} disabled={!mergeTarget}>
          <Icon name="check" size={18} />Fusionner
        </button>
      </div>
    </section>
  {/if}
{/if}

<style>
  .summary {
    margin: 8px 0 16px;
    font: var(--md-body-medium);
    color: var(--md-on-surface-variant);
  }
  .missing {
    color: var(--md-primary);
  }
  .settings {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
    margin-bottom: 8px;
  }
  .settings select {
    width: 100%;
  }
  .num {
    width: 2rem;
    text-align: right;
    font: var(--md-title-medium);
    color: var(--md-on-surface-variant);
    font-variant-numeric: tabular-nums;
  }
  .list-item {
    min-height: 80px;
  }
  .flag {
    color: var(--md-primary);
  }
  .merge {
    margin-top: 24px;
  }
  .title {
    font: var(--md-title-small);
    color: var(--md-primary);
    margin-bottom: 8px;
  }
  .merge-row {
    display: flex;
    gap: 12px;
    align-items: flex-end;
  }
  .merge-row select {
    width: 100%;
  }
  .merge-row button {
    height: 56px;
  }
  .grow {
    flex: 1;
    min-width: 0;
  }
  .thumb {
    position: relative;
    display: block;
    flex: none;
  }
  .check {
    position: absolute;
    top: 4px;
    left: 4px;
    display: grid;
    place-items: center;
    border-radius: var(--md-shape-full);
    background: var(--md-surface);
    color: var(--md-primary);
  }
  .selected {
    background: var(--md-secondary-container);
    color: var(--md-on-secondary-container);
  }
</style>
