<script lang="ts">
  import { fold } from '../core/search'
  import { formatRanges, missingNumbers } from '../core/series'
  import type { Series } from '../core/types'
  import { mergeSeries, updateSeries } from '../db/series'
  import { go } from '../lib/router.svelte'
  import { library } from '../lib/store.svelte'
  import BookMeta from './BookMeta.svelte'
  import Cover from './Cover.svelte'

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
    go(`/serie/${mergeTarget}`)
  }

  const KINDS: { value: Series['kind']; label: string }[] = [
    { value: undefined, label: '—' },
    { value: 'bd', label: 'BD' },
    { value: 'manga', label: 'Manga' },
    { value: 'roman', label: 'Roman' },
    { value: 'autre', label: 'Autre' },
  ]
</script>

{#if !library.ready}
  <p></p>
{:else if !series}
  <p class="muted">Cette série n’existe plus. <a href="#/series">Toutes les séries</a></p>
{:else}
  <a class="back" href="#/series">← Séries</a>
  <input
    class="name"
    value={series.name}
    aria-label="Nom de la série"
    onchange={(e) => {
      const name = e.currentTarget.value.trim()
      if (name) void updateSeries(id, { name })
    }}
  />
  <p class="summary">
    {books.length} tome{books.length > 1 ? 's' : ''} possédé{books.length > 1 ? 's' : ''}
    {#if missing.length}
      · <span class="missing">manque {formatRanges(missing)}</span>
    {:else if books.length > 1}
      · série complète{series.totalVolumes ? '' : ' jusqu’ici'}
    {/if}
  </p>

  <div class="settings">
    <label>
      Type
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
    <label>
      Nombre total de tomes
      <input
        type="number"
        min="1"
        value={series.totalVolumes ?? ''}
        placeholder="inconnu"
        onchange={(e) =>
          void updateSeries(id, { totalVolumes: Number(e.currentTarget.value) || undefined })}
      />
    </label>
  </div>

  <ul>
    {#each books as book (book.id)}
      <li>
        <a href="#/livre/{book.id}">
          <span class="num">{book.seriesNumber ?? '?'}</span>
          <Cover {book} size="sm" />
          <div class="text">
            <strong>{book.title || book.isbn13}</strong>
            <BookMeta {book} hideSeries />
          </div>
          {#if book.seriesToConfirm}<span class="flag">À confirmer</span>{/if}
        </a>
      </li>
    {/each}
  </ul>

  {#if others.length}
    <div class="merge">
      <label>
        Même série qu’une autre ? Fusionner avec
        <select bind:value={mergeTarget}>
          <option value="">Choisir…</option>
          {#each others as s (s.id)}<option value={s.id}>{s.name}</option>{/each}
        </select>
      </label>
      <button onclick={merge} disabled={!mergeTarget}>Fusionner</button>
    </div>
  {/if}
{/if}

<style>
  .back {
    display: inline-block;
    margin: 0.75rem 0 0.6rem;
    color: var(--muted);
    text-decoration: none;
    font-size: 0.9rem;
  }
  .name {
    font-size: 1.4rem;
    font-weight: 700;
    border-color: transparent;
    padding: 0.2rem 0.4rem;
    margin-left: -0.4rem;
  }
  .name:hover {
    border-color: color-mix(in srgb, var(--fg) 14%, transparent);
  }
  .summary {
    margin: 0.3rem 0 1rem;
    color: var(--muted);
    font-size: 0.9rem;
  }
  .missing {
    color: var(--accent);
  }
  .settings {
    display: flex;
    gap: 1rem;
    flex-wrap: wrap;
    margin-bottom: 1rem;
  }
  label {
    display: grid;
    gap: 0.25rem;
    font-size: 0.78rem;
    color: var(--muted);
  }
  .settings input {
    width: 9rem;
  }
  ul {
    list-style: none;
    padding: 0;
    margin: 0;
  }
  li a {
    display: flex;
    gap: 0.8rem;
    align-items: center;
    padding: 0.5rem 0.4rem;
    border-radius: var(--radius);
    color: inherit;
    text-decoration: none;
  }
  li a:hover {
    background: var(--accent-soft);
  }
  .num {
    width: 2rem;
    text-align: right;
    font-weight: 600;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }
  .text {
    flex: 1;
    min-width: 0;
    display: grid;
    font-size: 0.85rem;
  }
  .flag {
    font-size: 0.75rem;
    color: var(--accent);
  }
  .merge {
    margin-top: 2rem;
    display: flex;
    gap: 0.6rem;
    align-items: end;
    flex-wrap: wrap;
  }
  .muted {
    color: var(--muted);
  }
</style>
