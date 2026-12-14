<script lang="ts">
  import { createIndex, fold, searchBooks } from '../core/search'
  import { STATUS_LABELS, type Book, type ReadStatus } from '../core/types'
  import { library } from '../lib/store.svelte'
  import { tick } from '../lib/haptics'
  import BookMeta from './BookMeta.svelte'
  import Cover from './Cover.svelte'
  import Icon from './Icon.svelte'
  import Menu from './Menu.svelte'
  import TopAppBar from './TopAppBar.svelte'
  import UpdateBanner from './UpdateBanner.svelte'
  import BatchBar from './BatchBar.svelte'
  import { longpress } from '../lib/longpress'
  import { Selection } from '../lib/selection.svelte'

  const selection = new Selection()
  /** En mode sélection, un appui sélectionne au lieu d'ouvrir la fiche. */
  function select(e: MouseEvent, id: string) {
    if (!selection.active) return
    e.preventDefault()
    tick()
    selection.toggle(id)
  }
  function startSelect(id: string) {
    tick()
    selection.toggle(id)
  }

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

{#if selection.active}
  <BatchBar {selection} all={shown.map((b) => b.id)} />
{:else}<TopAppBar>
    <label class="search">
      <Icon name="search" />
      <input type="search" bind:value={query} placeholder="Rechercher un livre" />
      <Menu
        icon="sort"
        label="Trier"
        value={sort}
        items={[
          { value: 'recent', label: 'Ajout récent' },
          { value: 'title', label: 'Titre' },
          { value: 'author', label: 'Auteur' },
        ]}
        onselect={(v) => (sort = v as Sort)}
      />
      <button
        class="icon-button"
        onclick={() => (view = view === 'list' ? 'grid' : 'list')}
        aria-label={view === 'list' ? 'Afficher en grille' : 'Afficher en liste'}
        title={view === 'list' ? 'Grille' : 'Liste'}
      >
        <Icon name={view === 'list' ? 'grid' : 'list'} />
      </button>
    </label>
  </TopAppBar>{/if}

<UpdateBanner />

<section>
  {#if library.books.length > 0}<div class="chips" role="group" aria-label="Statut">
      <button class="chip" class:on={status === 'all'} onclick={() => (status = 'all')}>
        {#if status === 'all'}<Icon name="check" size={18} />{/if}Tous
      </button>
      {#each Object.entries(STATUS_LABELS) as [key, label] (key)}
        <button
          class="chip"
          class:on={status === key}
          onclick={() => {
            tick()
            status = status === key ? 'all' : (key as ReadStatus)
          }}
        >
          {#if status === key}<Icon name="check" size={18} />{/if}{label}
        </button>
      {/each}
    </div>{/if}

  {#if library.ready && library.books.length === 0}
    <div class="empty">
      <Icon name="library" size={48} />
      <p class="headline">Votre bibliothèque est vide</p>
      <p class="supporting-text">
        Scannez le code-barre de vos livres : ils s’ajoutent à la chaîne et leurs infos arrivent
        toutes seules.
      </p>
      <a class="button text" href="#/ajouter">Ajouter à la main</a>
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
            <a
              class="list-item ripple"
              class:selected={selection.has(book.id)}
              href="#/livre/{book.id}"
              aria-current={selection.has(book.id) ? 'true' : undefined}
              use:longpress={() => startSelect(book.id)}
              onclick={(e) => select(e, book.id)}
            >
              <span class="thumb">
                <Cover {book} size="sm" />
                {#if selection.has(book.id)}<span class="check">
                    <Icon name="check-circle" size={24} />
                  </span>{/if}
              </span>
              <div class="text">
                <span class="headline">{book.title || book.isbn13 || 'Sans titre'}</span>
                <span class="supporting"><BookMeta {book} /></span>
              </div>
              <span class="trailing" class:reading={book.status === 'reading'}>
                {STATUS_LABELS[book.status]}
              </span>
            </a>
          </li>
        {/each}
      </ul>
    {:else}
      <ul class="grid">
        {#each shown as book (book.id)}
          <li>
            <a
              class="ripple"
              class:selected={selection.has(book.id)}
              href="#/livre/{book.id}"
              title={book.title}
              aria-current={selection.has(book.id) ? 'true' : undefined}
              use:longpress={() => startSelect(book.id)}
              onclick={(e) => select(e, book.id)}
            >
              <span class="thumb">
                <Cover {book} />
                {#if selection.has(book.id)}<span class="check">
                    <Icon name="check-circle" size={24} />
                  </span>{/if}
              </span>
              <span class="gtitle">{book.title || book.isbn13}</span>
            </a>
          </li>
        {/each}
      </ul>
    {/if}
  {/if}
</section>

<style>
  .search {
    flex: 1;
    min-width: 0;
    height: 56px;
    margin: 0 0 0 -4px;
    display: flex;
    align-items: center;
    gap: 4px;
    padding-left: 16px;
    border-radius: var(--md-shape-full);
    background: var(--md-surface-container-high);
    color: var(--md-on-surface-variant);
    cursor: text;
  }
  .search input {
    flex: 1;
    min-width: 0;
    min-height: 0;
    height: 100%;
    border: none;
    padding: 0 0 0 8px;
    background: none;
    box-shadow: none;
  }
  .search input::-webkit-search-cancel-button {
    display: none;
  }
  .chips {
    display: flex;
    gap: 8px;
    padding: 8px var(--gutter);
    overflow-x: auto;
    scrollbar-width: none;
  }
  .chip {
    flex: none;
  }
  .count {
    font: var(--md-label-medium);
    color: var(--md-on-surface-variant);
    margin: 4px var(--gutter) 4px;
  }
  .list li {
    content-visibility: auto;
    contain-intrinsic-size: auto 80px;
  }
  .list-item {
    min-height: 80px;
  }
  .trailing.reading {
    color: var(--md-primary);
  }
  .grid {
    list-style: none;
    margin: 0;
    padding: 8px var(--gutter);
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(6.5rem, 1fr));
    gap: 16px 12px;
  }
  .grid li {
    content-visibility: auto;
    contain-intrinsic-size: auto 12rem;
  }
  .grid a {
    display: grid;
    gap: 6px;
    padding: 4px;
    margin: -4px;
    border-radius: var(--md-shape-sm);
    color: inherit;
    text-decoration: none;
  }
  .gtitle {
    font: var(--md-body-small);
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .empty {
    display: grid;
    justify-items: center;
    gap: 8px;
    text-align: center;
    padding: 64px 32px;
    color: var(--md-on-surface-variant);
  }
  .empty .headline {
    font: var(--md-title-medium);
    color: var(--md-on-surface);
    margin: 8px 0 0;
  }
  .empty p {
    margin: 0;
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
  .grid .selected :global(.cover) {
    outline: 3px solid var(--md-primary);
    outline-offset: -3px;
  }
</style>
