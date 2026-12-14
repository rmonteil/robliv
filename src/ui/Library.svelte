<script lang="ts">
  import { createIndex, fold, searchBooks } from '../core/search'
  import { STATUS_LABELS, type Book, type ReadStatus } from '../core/types'
  import { library } from '../lib/store.svelte'
  import BookMeta from './BookMeta.svelte'
  import Cover from './Cover.svelte'

  type Sort = 'recent' | 'title' | 'author'

  let query = $state('')
  let status = $state<ReadStatus | 'all'>('all')
  let sort = $state<Sort>((localStorage.getItem('robliv.sort') as Sort) ?? 'recent')
  let view = $state<'list' | 'grid'>(
    (localStorage.getItem('robliv.view') as 'list' | 'grid') ?? 'list',
  )

  $effect(() => localStorage.setItem('robliv.sort', sort))
  $effect(() => localStorage.setItem('robliv.view', view))

  const index = $derived(
    createIndex(library.books, new Map(library.series.map((s) => [s.id, s.name]))),
  )

  const compare: Record<Sort, (a: Book, b: Book) => number> = {
    recent: (a, b) => b.addedAt - a.addedAt,
    title: (a, b) => fold(a.title).localeCompare(fold(b.title), 'fr', { numeric: true }),
    author: (a, b) => fold(a.authors[0] ?? '~').localeCompare(fold(b.authors[0] ?? '~'), 'fr'),
  }

  const shown = $derived.by(() => {
    let list = searchBooks(index, library.books, query)
    if (status !== 'all') list = list.filter((b) => b.status === status)
    // Avec une recherche, l'ordre de pertinence prime.
    return query.trim() ? list : [...list].sort(compare[sort])
  })
</script>

<section>
  <div class="toolbar">
    <input
      class="search"
      type="search"
      bind:value={query}
      placeholder="Rechercher titre, auteur, série, ISBN…"
      aria-label="Rechercher"
    />
    <div class="row">
      <div class="chips" role="group" aria-label="Statut">
        <button class:on={status === 'all'} onclick={() => (status = 'all')}>Tous</button>
        {#each Object.entries(STATUS_LABELS) as [key, label] (key)}
          <button class:on={status === key} onclick={() => (status = key as ReadStatus)}>
            {label}
          </button>
        {/each}
      </div>
      <div class="right">
        <select bind:value={sort} aria-label="Trier">
          <option value="recent">Récents</option>
          <option value="title">Titre</option>
          <option value="author">Auteur</option>
        </select>
        <button
          class="icon"
          onclick={() => (view = view === 'list' ? 'grid' : 'list')}
          aria-label={view === 'list' ? 'Afficher en grille' : 'Afficher en liste'}
          title={view === 'list' ? 'Grille' : 'Liste'}
        >
          {view === 'list' ? '▦' : '☰'}
        </button>
      </div>
    </div>
  </div>

  {#if library.ready && library.books.length === 0}
    <div class="empty">
      <p>Votre bibliothèque est vide.</p>
      <div class="empty-actions">
        <a class="button primary" href="#/scanner">Scanner des livres</a>
        <a class="button" href="#/ajouter">Ajouter à la main</a>
      </div>
    </div>
  {:else}
    <p class="count">
      {shown.length} livre{shown.length > 1 ? 's' : ''}{shown.length !== library.books.length
        ? ` sur ${library.books.length}`
        : ''}
    </p>
    {#if view === 'list'}
      <ul class="list">
        {#each shown as book (book.id)}
          <li>
            <a href="#/livre/{book.id}">
              <Cover {book} size="sm" />
              <div class="text">
                <strong>{book.title || book.isbn13 || 'Sans titre'}</strong>
                <BookMeta {book} />
              </div>
              <span class="status {book.status}">{STATUS_LABELS[book.status]}</span>
            </a>
          </li>
        {/each}
      </ul>
    {:else}
      <ul class="grid">
        {#each shown as book (book.id)}
          <li>
            <a href="#/livre/{book.id}" title={book.title}>
              <Cover {book} />
              <span class="gtitle">{book.title || book.isbn13}</span>
            </a>
          </li>
        {/each}
      </ul>
    {/if}
  {/if}
</section>

<style>
  .toolbar {
    position: sticky;
    top: 0;
    z-index: 1;
    background: var(--bg);
    padding: 0.75rem 0 0.5rem;
    display: grid;
    gap: 0.6rem;
  }
  .search {
    width: 100%;
  }
  .row {
    display: flex;
    gap: 0.5rem;
    justify-content: space-between;
    align-items: center;
    flex-wrap: wrap;
  }
  .chips {
    display: flex;
    gap: 0.3rem;
  }
  .chips button {
    border-radius: 999px;
    padding: 0.3rem 0.75rem;
    font-size: 0.85rem;
  }
  .chips button.on {
    background: var(--accent);
    border-color: var(--accent);
    color: var(--bg);
  }
  .right {
    display: flex;
    gap: 0.3rem;
  }
  .count {
    color: var(--muted);
    font-size: 0.8rem;
    margin: 0.25rem 0 0.5rem;
  }
  ul {
    list-style: none;
    padding: 0;
    margin: 0;
  }
  .list li {
    content-visibility: auto;
    contain-intrinsic-size: auto 4.5rem;
  }
  .list a {
    display: flex;
    gap: 0.85rem;
    align-items: center;
    padding: 0.55rem 0.4rem;
    border-radius: var(--radius);
    color: inherit;
    text-decoration: none;
  }
  .list a:hover {
    background: var(--accent-soft);
  }
  .text {
    flex: 1;
    min-width: 0;
    display: grid;
    gap: 0.15rem;
    font-size: 0.85rem;
  }
  .text strong {
    font-size: 0.95rem;
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .status {
    font-size: 0.75rem;
    color: var(--muted);
    white-space: nowrap;
  }
  .status.reading {
    color: var(--accent);
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(6.5rem, 1fr));
    gap: 1rem 0.8rem;
  }
  .grid li {
    content-visibility: auto;
    contain-intrinsic-size: auto 12rem;
  }
  .grid a {
    display: grid;
    gap: 0.35rem;
    color: inherit;
    text-decoration: none;
  }
  .gtitle {
    font-size: 0.78rem;
    line-height: 1.25;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .empty-actions {
    display: flex;
    gap: 0.5rem;
    justify-content: center;
    flex-wrap: wrap;
  }
  .empty {
    text-align: center;
    padding: 4rem 1rem;
    color: var(--muted);
  }
</style>
