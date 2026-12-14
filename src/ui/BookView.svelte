<script lang="ts">
  import { STATUS_LABELS, type Book, type ReadStatus } from '../core/types'
  import { deleteBook, updateBook } from '../db/books'
  import { enrich } from '../lib/enrich'
  import { go } from '../lib/router.svelte'
  import { library } from '../lib/store.svelte'
  import BookMeta from './BookMeta.svelte'
  import Cover from './Cover.svelte'

  let { id }: { id: string } = $props()
  const book = $derived(library.books.find((b) => b.id === id))
  let confirmDelete = $state(false)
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

    {#if book.description}<p class="description">{book.description}</p>{/if}

    <div class="fields">
      <label>Titre <input value={book.title} onchange={text('title')} /></label>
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
