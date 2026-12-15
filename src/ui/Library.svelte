<script lang="ts">
  import { matchesSeries, sortBooks } from '../core/librarySort'
  import { loanedBooks } from '../core/loans'
  import { locationsOf, sameLocation } from '../core/locations'
  import { createIndex, searchBooks } from '../core/search'
  import { volumeLabel } from '../core/series'
  import { STATUS_LABELS, type ReadStatus } from '../core/types'
  import {
    clearFilters,
    hasFilters,
    libraryView,
    setSort,
    setView,
    type Sort,
  } from '../lib/libraryView.svelte'
  import { library } from '../lib/store.svelte'
  import OwnerFilter from './OwnerFilter.svelte'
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
  import { clearScanSession, scanSession } from '../lib/scanSession.svelte'
  import type { Book } from '../core/types'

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

  const v = libraryView

  const index = $derived(
    createIndex(library.books, new Map(library.series.map((s) => [s.id, s.name]))),
  )
  const seriesById = $derived(new Map(library.series.map((s) => [s.id, s])))

  $effect(() => {
    if (!['all', 'in', 'none', 'confirm'].includes(v.series) && !seriesById.has(v.series))
      v.series = 'all'
  })

  /** Livres de la dernière session de scan, montrés à part tant que la section est ouverte. */
  const recent = $derived.by(() => {
    if (v.query.trim()) return []
    const byId = new Map(library.books.map((b) => [b.id, b]))
    return scanSession.ids.map((id) => byId.get(id)).filter((b): b is Book => !!b)
  })
  const recentIds = $derived(new Set(recent.map((b) => b.id)))
  /** Total hors section « Ajoutés à l'instant ». */
  const total = $derived(library.books.length - recentIds.size)

  function selectRecent() {
    tick()
    selection.ids = recent.map((b) => b.id)
  }

  const shown = $derived.by(() => {
    let list = searchBooks(index, library.books, v.query)
    if (recentIds.size) list = list.filter((b) => !recentIds.has(b.id))
    if (v.status !== 'all') list = list.filter((b) => b.status === v.status)
    if (v.series !== 'all') list = list.filter((b) => matchesSeries(b, v.series))
    if (v.loaned) list = loanedBooks(list)
    if (v.location === 'none') list = list.filter((b) => !b.location?.trim())
    else if (v.location !== 'all') list = list.filter((b) => sameLocation(b.location, v.location))
    // Avec une recherche, l'ordre de pertinence prime ; les prêts restent triés par retour.
    return v.query.trim() || v.loaned ? list : sortBooks(list, v.sort, seriesById)
  })

  const SORT_LABELS: Record<Sort, string> = {
    recent: 'Ajout récent',
    oldest: 'Ajout ancien',
    title: 'Titre',
    author: 'Auteur',
    series: 'Série',
    status: 'Statut de lecture',
  }
  const seriesItems = $derived([
    { value: 'all', label: 'Toutes' },
    { value: 'in', label: 'Dans une série' },
    { value: 'none', label: 'Sans série' },
    { value: 'confirm', label: 'Série à confirmer' },
    ...[...library.series]
      .sort((a, b) => a.name.localeCompare(b.name, 'fr', { numeric: true }))
      .map((s) => ({ value: s.id, label: s.name })),
  ])
  const statusItems = [
    { value: 'all', label: 'Tous les statuts' },
    ...Object.entries(STATUS_LABELS).map(([value, label]) => ({ value, label })),
  ]
  const places = $derived(locationsOf(library.books))
  const loanCount = $derived(library.books.filter((b) => b.loan).length)
  const placeItems = $derived([
    { value: 'all', label: 'Partout' },
    { value: 'none', label: 'Lieu non précisé' },
    ...places.map((p) => ({ value: p.name, label: `${p.name} (${p.count})` })),
  ])
  const seriesChip = $derived(
    v.series === 'all'
      ? 'Série'
      : (seriesItems.find((i) => i.value === v.series)?.label ?? 'Série'),
  )
</script>

{#snippet row(book: Book)}
  {@const series = book.seriesId ? seriesById.get(book.seriesId) : undefined}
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
        {#if series}
          <!-- Livre d'une série : titre du tome (Tnn) / série / auteurs. -->
          <span class="headline">{volumeLabel(book)}</span>
          <span class="series-name">{series.name}</span>
          <span class="supporting"><BookMeta {book} hideSeries /></span>
        {:else}
          <span class="headline">{book.title || book.isbn13 || 'Sans titre'}</span>
          <span class="supporting"><BookMeta {book} /></span>
        {/if}
      </div>
      <!-- Statut discret : « En cours » mis en avant, « Lu » en simple coche, rien pour « À lire ». -->
      {#if book.status === 'reading'}
        <span class="badge-reading">En cours</span>
      {:else if book.status === 'read'}
        <span class="trailing-icon" title="Lu" aria-label="Lu">
          <Icon name="check" size={20} />
        </span>
      {/if}
    </a>
  </li>
{/snippet}

{#snippet tile(book: Book)}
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
{/snippet}

{#if selection.active}
  <BatchBar {selection} all={[...recent, ...shown].map((b) => b.id)} />
{:else}<TopAppBar>
    <label class="search-bar">
      <Icon name="search" />
      <input type="search" bind:value={v.query} placeholder="Rechercher un livre" />
      <Menu
        icon="sort"
        label="Trier"
        value={v.sort}
        items={Object.entries(SORT_LABELS).map(([value, label]) => ({ value, label }))}
        onselect={(s) => setSort(s as Sort)}
      />
      <button
        class="icon-button"
        onclick={() => setView(v.view === 'list' ? 'grid' : 'list')}
        aria-label={v.view === 'list' ? 'Afficher en grille' : 'Afficher en liste'}
        title={v.view === 'list' ? 'Grille' : 'Liste'}
      >
        <Icon name={v.view === 'list' ? 'grid' : 'list'} />
      </button>
    </label>
  </TopAppBar>{/if}

<UpdateBanner />

<section>
  {#if library.allBooks.length > 0}<div class="chips" role="group" aria-label="Filtres">
      {#if hasFilters()}
        <button class="chip" onclick={clearFilters} aria-label="Effacer les filtres">
          <Icon name="close" size={18} />Effacer
        </button>
      {/if}
      <OwnerFilter />
      <Menu
        chip={v.status === 'all' ? 'Statut de lecture' : STATUS_LABELS[v.status]}
        active={v.status !== 'all'}
        label="Filtrer par statut de lecture"
        value={v.status}
        items={statusItems}
        onselect={(s) => {
          tick()
          v.status = s as ReadStatus | 'all'
        }}
      />
      {#if loanCount || v.loaned}
        <button
          class="chip"
          class:on={v.loaned}
          onclick={() => {
            tick()
            v.loaned = !v.loaned
          }}
        >
          {#if v.loaned}<Icon name="check" size={18} />{/if}Prêtés ({loanCount})
        </button>
      {/if}
      {#if library.series.length}
        <Menu
          chip={seriesChip}
          active={v.series !== 'all'}
          label="Filtrer par série"
          value={v.series}
          items={seriesItems}
          onselect={(s) => {
            tick()
            v.series = s
          }}
        />
      {/if}
      <!-- Filtre « Lieux » utile seulement à partir de deux lieux (ou s'il est déjà appliqué). -->
      {#if places.length >= 2 || v.location !== 'all'}
        <Menu
          chip={v.location === 'all'
            ? 'Lieux'
            : v.location === 'none'
              ? 'Lieu non précisé'
              : v.location}
          active={v.location !== 'all'}
          label="Filtrer par lieu"
          value={v.location}
          items={placeItems}
          onselect={(l) => {
            tick()
            v.location = l
          }}
        />
      {/if}
    </div>{/if}

  {#if library.ready && library.allBooks.length === 0}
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
    {#if recent.length}
      <div class="recent" role="region" aria-label="Ajoutés à l’instant">
        <div class="recent-head">
          <h2 class="section-title">
            Ajoutés à l’instant ({recent.length})
          </h2>
          <button class="text" onclick={selectRecent}>Sélectionner</button>
          <button
            class="icon-button"
            onclick={() => {
              tick()
              selection.clear()
              clearScanSession()
            }}
            aria-label="Fermer la section « Ajoutés à l’instant »"
            title="Fermer"
          >
            <Icon name="close" />
          </button>
        </div>
        {#if v.view === 'list'}
          <ul class="list">
            {#each recent as book (book.id)}{@render row(book)}{/each}
          </ul>
        {:else}
          <ul class="grid">
            {#each recent as book (book.id)}{@render tile(book)}{/each}
          </ul>
        {/if}
      </div>
    {/if}
    <p class="count">
      {shown.length} livre{shown.length > 1 ? 's' : ''}{shown.length !== total
        ? ` sur ${total}`
        : ''}
    </p>
    {#if v.view === 'list'}
      <ul class="list">
        {#each shown as book (book.id)}{@render row(book)}{/each}
      </ul>
    {:else}
      <ul class="grid">
        {#each shown as book (book.id)}{@render tile(book)}{/each}
      </ul>
    {/if}
  {/if}
</section>

<style>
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
  /* Section des livres de la dernière session de scan, posée sur un conteneur tonal. */
  .recent {
    margin: 8px 12px 4px;
    padding-bottom: 8px;
    border-radius: var(--md-shape-lg);
    background: var(--md-surface-container-low);
    overflow: hidden;
  }
  .recent-head {
    display: flex;
    align-items: center;
    gap: 4px;
    padding-right: 4px;
  }
  .recent-head .section-title {
    flex: 1;
    margin: 0;
    padding: 12px 4px 8px var(--gutter);
  }
  .recent-head button.text {
    min-height: 48px;
  }
  .count {
    font: var(--md-label-medium);
    color: var(--md-on-surface-variant);
    margin: 4px var(--gutter) 4px;
  }
  .list li {
    content-visibility: auto;
    contain-intrinsic-size: auto 88px;
  }
  .list-item {
    min-height: 88px;
    padding-top: 12px;
    padding-bottom: 12px;
  }
  .list .headline {
    white-space: normal;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
  }
  /* Nom de la série : première ligne du texte d'appui, même style que les auteurs. */
  .series-name {
    font: var(--md-body-medium);
    color: var(--md-on-surface-variant);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .badge-reading {
    flex: none;
    font: var(--md-label-small);
    padding: 2px 8px;
    border-radius: var(--md-shape-full);
    background: var(--md-secondary-container);
    color: var(--md-on-secondary-container);
  }
  .trailing-icon {
    flex: none;
    display: grid;
    color: var(--md-on-surface-variant);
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
