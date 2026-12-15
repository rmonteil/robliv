<script lang="ts">
  import { fold } from '../core/search'
  import { formatRanges, missingNumbers } from '../core/series'
  import type { Series } from '../core/types'
  import { mergeSeries, setBookSeries, updateSeries } from '../db/series'
  import { replace } from '../lib/router.svelte'
  import { library } from '../lib/store.svelte'
  import BookMeta from './BookMeta.svelte'
  import Cover from './Cover.svelte'
  import Icon from './Icon.svelte'
  import TopAppBar from './TopAppBar.svelte'
  import SeriesTitles from './SeriesTitles.svelte'
  import BatchBar from './BatchBar.svelte'
  import { tick as haptic } from '../lib/haptics'
  import { longpress } from '../lib/longpress'
  import { Selection } from '../lib/selection.svelte'
  import { pendingVolumes } from '../core/newVolumes'
  import { normalizeIsbn } from '../core/isbn'
  import { quickAddIsbn } from '../db/books'
  import { enrich } from '../lib/enrich'
  import { runChecks, volumeCheck } from '../lib/newVolumes.svelte'
  import { showSnackbar } from '../lib/snackbar.svelte'
  import type { Book, NewVolume } from '../core/types'
  import { seriesView } from '../lib/seriesView.svelte'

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
  /** Écran « Harmoniser les titres » ouvert par-dessus la fiche. */
  let renaming = $state(false)

  // Tomes parus trouvés à la BnF (alerte « nouveaux tomes »).
  const fresh = $derived(series ? pendingVolumes(series, library.allBooks) : [])
  // Tomes manquants (trous dans la suite, ou jusqu'au total connu), intercalés grisés dans la
  // liste quand on les affiche. Ceux que la BnF signale comme parus restent dans « Parus récemment ».
  const gaps = $derived.by(() => {
    const shown = new Set(fresh.map((v) => v.number))
    return missing.filter((n) => !shown.has(n))
  })
  type Row = { book: Book; number?: number } | { book?: undefined; number: number; title?: string }
  const rows = $derived.by((): Row[] => {
    const owned: Row[] = books.map((book) => ({ book, number: book.seriesNumber }))
    if (!seriesView.showMissing || !gaps.length) return owned
    const titles = new Map((series?.newVolumes ?? []).map((v) => [v.number, v.title]))
    const holes: Row[] = gaps.map((number) => ({ number, title: titles.get(number) }))
    return [...owned, ...holes].sort((a, b) => (a.number ?? 999) - (b.number ?? 999))
  })

  async function addVolume(v: NewVolume) {
    if (!v.isbn) return
    const r = await quickAddIsbn(v.isbn, normalizeIsbn, undefined, library.addOwner)
    if (r.status === 'added') {
      await setBookSeries(r.book.id, series!.name, v.number)
      void enrich(r.book)
      showSnackbar(`Tome ${v.number} ajouté`)
    } else if (r.status === 'duplicate') showSnackbar('Déjà dans votre bibliothèque')
  }
  async function dismissVolume(v: NewVolume) {
    if (!series) return
    const before = series.dismissedVolumes
    await updateSeries(id, { dismissedVolumes: [...(before ?? []), v.number] })
    showSnackbar({
      text: `Tome ${v.number} ignoré`,
      action: 'Annuler',
      onAction: () => void updateSeries(id, { dismissedVolumes: before }),
    })
  }
  async function checkThis() {
    const n = await runChecks({ force: true, only: id })
    if (!n && !fresh.length) showSnackbar('Aucun nouveau tome trouvé à la BnF')
  }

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

{#if renaming && series}
  <SeriesTitles {series} {books} onclose={() => (renaming = false)} />
{:else if selection.active}
  <BatchBar {selection} all={books.map((b) => b.id)} />
{:else}
  <TopAppBar back title={series?.name ?? ''}>
    {#snippet actions()}
      {#if gaps.length}
        <button
          class="icon-button"
          aria-pressed={seriesView.showMissing}
          aria-label={seriesView.showMissing
            ? 'Cacher les tomes manquants'
            : 'Afficher les tomes manquants'}
          title={seriesView.showMissing
            ? 'Cacher les tomes manquants'
            : 'Afficher les tomes manquants'}
          onclick={() => {
            haptic()
            seriesView.showMissing = !seriesView.showMissing
          }}
        >
          <Icon name={seriesView.showMissing ? 'visibility' : 'visibility-off'} />
        </button>
      {/if}
      {#if books.length > 1}
        <button
          class="icon-button"
          aria-label="Harmoniser les titres"
          title="Harmoniser les titres"
          onclick={() => (renaming = true)}
        >
          <Icon name="edit-note" />
        </button>
      {/if}
    {/snippet}
  </TopAppBar>
{/if}

{#if renaming && series}
  <!-- Écran d'harmonisation des titres affiché à la place de la fiche. -->
{:else if !library.ready}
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
    {#each rows as row (row.book?.id ?? `manque-${row.number}`)}
      {#if !row.book}
        <li class="list-item missing-item" aria-label="Tome {row.number} manquant">
          <span class="num">{row.number}</span>
          <span class="thumb"><span class="slot"></span></span>
          <div class="text">
            <span class="headline">{row.title ?? `Tome ${row.number}`}</span>
            <span class="supporting">Manquant</span>
          </div>
        </li>
      {:else}
        {@const book = row.book}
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
      {/if}
    {/each}
  </ul>

  {#if fresh.length || volumeCheck.enabled}
    <section class="page fresh">
      <h2 class="title">Parus récemment</h2>
      {#if fresh.length}
        <p class="hint">Tomes recensés par la BnF que vous n’avez pas encore.</p>
      {:else}
        <p class="hint">
          {series.volumesCheckedAt
            ? `Aucun nouveau tome à la BnF (vérifié le ${new Date(series.volumesCheckedAt).toLocaleDateString('fr-FR')}).`
            : 'Pas encore vérifiée auprès de la BnF.'}
        </p>
      {/if}
    </section>
    {#if fresh.length}
      <ul class="list">
        {#each fresh as v (v.number)}
          <li class="list-item fresh-item">
            <span class="num">{v.number}</span>
            <div class="text">
              <span class="headline">{v.title ?? `Tome ${v.number}`}</span>
              <span class="supporting">
                {v.year ? `Paru en ${v.year}` : 'Paru'}
              </span>
            </div>
            {#if v.isbn}
              <button class="text" onclick={() => addVolume(v)}>Ajouter</button>
            {/if}
            <button
              class="icon-button"
              onclick={() => dismissVolume(v)}
              aria-label="Ignorer le tome {v.number}"
              title="Ignorer"
            >
              <Icon name="close" />
            </button>
          </li>
        {/each}
      </ul>
    {/if}
    {#if volumeCheck.enabled}
      <div class="page">
        <button class="text" onclick={checkThis} disabled={volumeCheck.running}>
          <Icon name="sync" size={18} />
          {volumeCheck.running ? 'Vérification…' : 'Vérifier maintenant'}
        </button>
      </div>
    {/if}
  {/if}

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
  /* Tome manquant : même ligne qu'un tome possédé, en retrait (grisé), sans action. */
  .missing-item > * {
    opacity: 0.5;
  }
  .slot {
    display: block;
    width: 48px;
    aspect-ratio: 2 / 3;
    border: 1px dashed var(--md-outline);
    border-radius: var(--md-shape-xs);
  }
  .flag {
    color: var(--md-primary);
  }
  .merge,
  .fresh {
    margin-top: 24px;
  }
  .fresh-item .headline {
    white-space: normal;
  }
  .hint {
    margin: 0;
    font: var(--md-body-medium);
    color: var(--md-on-surface-variant);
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
