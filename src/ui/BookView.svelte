<script lang="ts">
  import { STATUS_LABELS, type Book, type ReadStatus } from '../core/types'
  import { deleteBook, updateBook } from '../db/books'
  import { autoAssignSeries, confirmSeries, setBookSeries } from '../db/series'
  import { enrich } from '../lib/enrich'
  import { go } from '../lib/router.svelte'
  import { library, seriesOf } from '../lib/store.svelte'
  import BookMeta from './BookMeta.svelte'
  import Cover from './Cover.svelte'

  let { id }: { id: string } = $props()
  const book = $derived(library.books.find((b) => b.id === id))
  const series = $derived(book ? seriesOf(book) : undefined)
  let editSeries = $state(false)
  let seriesName = $state('')
  let seriesNumber = $state('')
  let confirmDelete = $state(false)

  function startEditSeries() {
    seriesName = series?.name ?? ''
    seriesNumber = book?.seriesNumber?.toString() ?? ''
    editSeries = true
  }

  async function saveSeries(e: Event) {
    e.preventDefault()
    const n = Number(seriesNumber.replace(',', '.'))
    await setBookSeries(
      id,
      seriesName.trim() || null,
      seriesNumber && Number.isFinite(n) ? n : undefined,
    )
    editSeries = false
  }
  let refreshing = $state(false)

  function save(changes: Partial<Book>) {
    void updateBook(id, changes)
  }

  const text = (key: keyof Book) => (e: Event) =>
    save({ [key]: (e.currentTarget as HTMLInputElement).value.trim() || undefined })

  async function refresh() {
    if (!book) return
    refreshing = true
    await enrich(book, { force: true })
    refreshing = false
  }

  async function remove() {
    if (!confirmDelete) {
      confirmDelete = true
      return
    }
    await deleteBook(id)
    go('/')
  }
</script>

{#if !library.ready}
  <p></p>
{:else if !book}
  <p class="muted">Ce livre n’existe plus. <a href="#/">Retour à la bibliothèque</a></p>
{:else}
  <article>
    <a class="back" href="#/">← Bibliothèque</a>
    <header>
      <Cover {book} size="lg" />
      <div>
        <h1>{book.title || 'Sans titre'}</h1>
        {#if book.subtitle}<p class="subtitle">{book.subtitle}</p>{/if}
        <p><BookMeta {book} /></p>
        <div class="status" role="group" aria-label="Statut de lecture">
          {#each Object.entries(STATUS_LABELS) as [key, label] (key)}
            <button
              class:on={book.status === key}
              onclick={() => save({ status: key as ReadStatus })}
            >
              {label}
            </button>
          {/each}
        </div>
        <div class="rating" role="group" aria-label="Note">
          {#each [1, 2, 3, 4, 5] as n (n)}
            <button
              class:on={(book.rating ?? 0) >= n}
              aria-label="{n} sur 5"
              onclick={() => save({ rating: book.rating === n ? undefined : n })}
            >
              ★
            </button>
          {/each}
        </div>
      </div>
    </header>

    <div class="series">
      {#if editSeries}
        <form onsubmit={saveSeries}>
          <input
            bind:value={seriesName}
            list="series-names"
            placeholder="Nom de la série (vide = aucune)"
            aria-label="Série"
          />
          <input
            class="number"
            bind:value={seriesNumber}
            inputmode="decimal"
            placeholder="Tome"
            aria-label="Numéro de tome"
          />
          <button class="primary" type="submit">OK</button>
          <button type="button" onclick={() => (editSeries = false)}>Annuler</button>
          <datalist id="series-names">
            {#each library.series as s (s.id)}<option value={s.name}></option>{/each}
          </datalist>
        </form>
      {:else if series}
        <span>
          Série <a href="#/serie/{series.id}">{series.name}</a>{book.seriesNumber !== undefined
            ? `, tome ${book.seriesNumber}`
            : ''}
        </span>
        {#if book.seriesToConfirm}
          <span class="flag">détectée automatiquement</span>
          <button class="small primary" onclick={() => confirmSeries(id)}>Confirmer</button>
        {/if}
        <button class="small" onclick={startEditSeries}>Modifier</button>
      {:else}
        <span class="muted">Aucune série</span>
        <button class="small" onclick={startEditSeries}>Ajouter à une série</button>
      {/if}
    </div>

    {#if book.description}<p class="description">{book.description}</p>{/if}

    <div class="fields">
      <label>
        Titre
        <input
          value={book.title}
          onchange={async (e) => {
            await updateBook(id, { title: e.currentTarget.value.trim() })
            await autoAssignSeries(id)
          }}
        />
      </label>
      <label>Sous-titre <input value={book.subtitle ?? ''} onchange={text('subtitle')} /></label>
      <label>
        Auteurs
        <input
          value={book.authors.join(', ')}
          onchange={(e) =>
            save({
              authors: e.currentTarget.value
                .split(',')
                .map((a) => a.trim())
                .filter(Boolean),
            })}
        />
      </label>
      <label>Éditeur <input value={book.publisher ?? ''} onchange={text('publisher')} /></label>
      <label>
        Année <input value={book.publishedDate ?? ''} onchange={text('publishedDate')} />
      </label>
      <label>
        Pages
        <input
          type="number"
          min="0"
          value={book.pages ?? ''}
          onchange={(e) => save({ pages: Number(e.currentTarget.value) || undefined })}
        />
      </label>
      <label>Emplacement <input value={book.location ?? ''} onchange={text('location')} /></label>
      <label class="wide">
        Notes
        <textarea rows="3" value={book.notes ?? ''} onchange={text('notes')}></textarea>
      </label>
    </div>

    <footer>
      <span class="muted small">
        {#if book.isbn13}ISBN {book.isbn13} ·{/if}
        Ajouté le {new Date(book.addedAt).toLocaleDateString('fr-FR')}
        {#if book.metaSources?.length}· Infos : {book.metaSources.join(', ')}{/if}
      </span>
      <div class="actions">
        {#if book.isbn13}
          <button onclick={refresh} disabled={refreshing}>
            {refreshing ? 'Recherche…' : 'Compléter depuis internet'}
          </button>
        {/if}
        <button class="danger" onclick={remove} onblur={() => (confirmDelete = false)}>
          {confirmDelete ? 'Confirmer la suppression' : 'Supprimer'}
        </button>
      </div>
    </footer>
  </article>
{/if}

<style>
  .back {
    display: inline-block;
    margin: 0.75rem 0 1rem;
    color: var(--muted);
    text-decoration: none;
    font-size: 0.9rem;
  }
  header {
    display: flex;
    gap: 1.2rem;
    align-items: flex-start;
  }
  h1 {
    font-size: 1.4rem;
    margin: 0 0 0.2rem;
    line-height: 1.2;
  }
  .subtitle {
    margin: 0 0 0.3rem;
    color: var(--muted);
  }
  header p {
    margin: 0 0 0.8rem;
    font-size: 0.9rem;
  }
  .status {
    display: flex;
    gap: 0.3rem;
    flex-wrap: wrap;
  }
  .status button {
    border-radius: 999px;
    font-size: 0.85rem;
    padding: 0.3rem 0.75rem;
  }
  .status button.on {
    background: var(--accent);
    border-color: var(--accent);
    color: var(--bg);
  }
  .rating {
    margin-top: 0.6rem;
    display: flex;
  }
  .rating button {
    border: none;
    background: none;
    padding: 0 0.1rem;
    font-size: 1.3rem;
    color: color-mix(in srgb, var(--fg) 20%, transparent);
  }
  .rating button.on {
    color: var(--accent);
  }
  .series {
    margin-top: 1.2rem;
    display: flex;
    gap: 0.5rem;
    align-items: center;
    flex-wrap: wrap;
    font-size: 0.9rem;
  }
  .series form {
    display: flex;
    gap: 0.4rem;
    flex-wrap: wrap;
    width: 100%;
  }
  .series form input {
    flex: 1;
    min-width: 10rem;
  }
  .series form input.number {
    flex: 0 0 5rem;
    min-width: 0;
  }
  .flag {
    font-size: 0.78rem;
    color: var(--accent);
  }
  button.small {
    padding: 0.25rem 0.7rem;
    font-size: 0.82rem;
  }
  .description {
    margin: 1.2rem 0 0;
    font-size: 0.9rem;
    line-height: 1.5;
    color: var(--muted);
  }
  .fields {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr));
    gap: 0.8rem;
    margin: 1.5rem 0;
  }
  label {
    display: grid;
    gap: 0.25rem;
    font-size: 0.78rem;
    color: var(--muted);
  }
  label input,
  label textarea {
    font-size: 0.95rem;
    color: var(--fg);
  }
  .wide {
    grid-column: 1 / -1;
  }
  footer {
    display: grid;
    gap: 0.8rem;
  }
  .actions {
    display: flex;
    gap: 0.5rem;
    flex-wrap: wrap;
  }
  .danger {
    color: #b4463a;
  }
  .muted {
    color: var(--muted);
  }
  .small {
    font-size: 0.78rem;
  }
</style>
