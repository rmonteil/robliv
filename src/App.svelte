<script lang="ts">
  import { onMount } from 'svelte'
  import { startUpdateChecks } from './lib/appUpdate.svelte'
  import { enrichPending, repairMetadataOnce } from './lib/enrich'
  import { startLoanReminders } from './lib/loanReminders.svelte'
  import { startMonthlyRecap } from './lib/monthlyRecap.svelte'
  import { startNative } from './lib/native.svelte'
  import { startNewVolumeChecks } from './lib/newVolumes.svelte'
  import { go, previousPath, replace, route, tab } from './lib/router.svelte'
  import { startSync, sync } from './lib/sync.svelte'
  import AddView from './ui/AddView.svelte'
  import BookView from './ui/BookView.svelte'
  import Icon from './ui/Icon.svelte'
  import type { IconName } from './ui/icons'
  import Library from './ui/Library.svelte'
  import ScanView from './ui/ScanView.svelte'
  import SeriesDetail from './ui/SeriesDetail.svelte'
  import SeriesList from './ui/SeriesList.svelte'
  import SettingsView from './ui/SettingsView.svelte'
  import SettingsPage from './ui/settings/SettingsPage.svelte'
  import StatsView from './ui/StatsView.svelte'
  import Snackbar from './ui/Snackbar.svelte'

  const bookId = $derived(route.path.match(/^\/livre\/(.+)$/)?.[1])
  const routes: Record<string, string> = {
    '/scanner': 'scan',
    '/ajouter': 'add',
    '/reglages': 'settings',
    '/series': 'series',
    '/stats': 'stats',
  }
  const seriesId = $derived(route.path.match(/^\/serie\/(.+)$/)?.[1])
  const settingsId = $derived(route.path.match(/^\/reglages\/(.+)$/)?.[1])
  const section = $derived(
    bookId
      ? 'book'
      : seriesId
        ? 'serie'
        : settingsId
          ? 'settings-page'
          : (routes[route.path] ?? 'library'),
  )
  /** Onglets principaux : barre de navigation visible, et bouton Scanner sur les listes. */
  const topLevel = $derived(['library', 'series', 'stats', 'settings'].includes(section))
  const DESTINATIONS: { path: string; label: string; icon: IconName; on: string[] }[] = [
    { path: '/', label: 'Bibliothèque', icon: 'library', on: ['library', 'book'] },
    { path: '/series', label: 'Séries', icon: 'series', on: ['series', 'serie'] },
    { path: '/stats', label: 'Statistiques', icon: 'stats', on: ['stats'] },
    { path: '/reglages', label: 'Réglages', icon: 'settings', on: ['settings', 'settings-page'] },
  ]

  /**
   * Grand écran (≥ 1100 px) : liste à gauche, fiche à droite (disposition « liste-détail » M3).
   * La liste reste affichée et garde sa position ; ouvrir une autre fiche remplace celle de droite.
   */
  const wideQuery = matchMedia('(min-width: 1100px)')
  let wide = $state(wideQuery.matches)
  wideQuery.addEventListener('change', () => (wide = wideQuery.matches))

  type Pane = { kind: 'library' } | { kind: 'series' } | { kind: 'serie'; id: string }
  const panes = $derived.by((): { list: Pane; detail: 'book' | 'serie' | null } | null => {
    if (!wide) return null
    if (section === 'library') return { list: { kind: 'library' }, detail: null }
    if (section === 'series') return { list: { kind: 'series' }, detail: null }
    if (section === 'serie') return { list: { kind: 'series' }, detail: 'serie' }
    if (section === 'book') {
      const from = previousPath()?.match(/^\/serie\/(.+)$/)?.[1]
      return { list: from ? { kind: 'serie', id: from } : { kind: 'library' }, detail: 'book' }
    }
    return null
  })
  $effect(() => {
    document.documentElement.classList.toggle('two-pane', !!panes)
  })

  const showFab = $derived(section === 'library' || section === 'series' || !!panes)
  /** Onglet à allumer : un livre ouvert depuis une série reste sous « Séries ». */
  const navSection = $derived(
    section === 'book' && previousPath()?.startsWith('/serie/') ? 'serie' : section,
  )

  /** Repère, dans la liste de gauche, l'élément dont la fiche est ouverte à droite. */
  const openStyle = $derived(
    panes?.detail && /^[\w/-]+$/.test(route.path)
      ? `<style>.list-pane a[href="#${route.path}"]{background:var(--md-secondary-container);color:var(--md-on-secondary-container)}</style>`
      : '',
  )

  /** Dans la liste de gauche, ouvrir une autre fiche remplace celle affichée (pas d'empilement). */
  function onClick(e: MouseEvent) {
    if (!panes?.detail || e.defaultPrevented) return
    const a = (e.target as Element).closest<HTMLAnchorElement>('.list-pane a[href^="#/"]')
    const path = a?.getAttribute('href')?.slice(1)
    if (!path) return
    const kind = path.startsWith('/livre/') ? 'book' : path.startsWith('/serie/') ? 'serie' : null
    if (kind !== panes.detail) return
    e.preventDefault()
    replace(path)
  }

  /** FAB étendu en haut de liste, réduit à son icône quand on défile vers le bas (comme Gmail). */
  let fabSmall = $state(false)
  let lastY = 0
  function onScroll() {
    const y = scrollY
    if (Math.abs(y - lastY) < 8) return
    fabSmall = y > 56 && y > lastY
    lastY = y
  }

  onMount(() => {
    void enrichPending().then(() => (navigator.onLine ? repairMetadataOnce() : undefined))
    void startUpdateChecks()
    startSync()
    startLoanReminders()
    startMonthlyRecap()
    startNewVolumeChecks()
    void startNative()
  })
</script>

<svelte:window onscroll={onScroll} onclick={onClick} />
<!-- eslint-disable-next-line svelte/no-at-html-tags -- chemin filtré ci-dessus -->
<svelte:head>{@html openStyle}</svelte:head>

<div class="shell" class:top-level={topLevel} class:scanning={section === 'scan'}>
  <nav class="nav" aria-label="Navigation principale">
    {#each DESTINATIONS as d (d.path)}
      {@const on = d.on.includes(navSection)}
      <a
        href="#{d.path}"
        class:on
        aria-current={on ? 'page' : undefined}
        onclick={(e) => {
          e.preventDefault()
          tab(d.path)
        }}
      >
        <span class="indicator ripple">
          <Icon name={on ? (`${d.icon}-fill` as IconName) : d.icon} />
          {#if d.path === '/reglages' && sync.connected && (sync.status === 'error' || sync.status === 'needs-auth')}
            <span class="badge" title="Synchronisation à vérifier"></span>
          {/if}
        </span>
        <span class="label">{d.label}</span>
      </a>
    {/each}
  </nav>

  <div class="content">
    {#if panes}
      <main class="panes">
        <div class="list-pane">
          {#if panes.list.kind === 'library'}
            <Library />
          {:else if panes.list.kind === 'series'}
            <SeriesList />
          {:else}
            {#key panes.list.id}<SeriesDetail id={panes.list.id} />{/key}
          {/if}
        </div>
        <div class="detail-pane">
          {#if panes.detail === 'book' && bookId}
            {#key bookId}<div class="detail-in"><BookView id={bookId} /></div>{/key}
          {:else if panes.detail === 'serie' && seriesId}
            {#key seriesId}<div class="detail-in"><SeriesDetail id={seriesId} /></div>{/key}
          {:else}
            <div class="detail-empty">
              <Icon name={panes.list.kind === 'library' ? 'library' : 'series'} size={48} />
              <p>
                {panes.list.kind === 'library'
                  ? 'Choisissez un livre pour afficher sa fiche.'
                  : 'Choisissez une série pour voir ses tomes.'}
              </p>
            </div>
          {/if}
        </div>
      </main>
    {:else}
      <main>
        {#if bookId}
          {#key bookId}<BookView id={bookId} />{/key}
        {:else if seriesId}
          {#key seriesId}<SeriesDetail id={seriesId} />{/key}
        {:else if section === 'series'}
          <SeriesList />
        {:else if section === 'scan'}
          <ScanView />
        {:else if section === 'add'}
          <AddView />
        {:else if section === 'stats'}
          <StatsView />
        {:else if settingsId}
          {#key settingsId}<SettingsPage id={settingsId} />{/key}
        {:else if section === 'settings'}
          <SettingsView />
        {:else}
          <Library />
        {/if}
      </main>
    {/if}
  </div>

  {#if showFab}
    <button
      class="fab"
      class:small={fabSmall}
      onclick={() => go('/scanner')}
      aria-label="Scanner des livres"
    >
      <Icon name="scan" />
      <span class="fab-label">Scanner</span>
    </button>
  {/if}
  <Snackbar />
</div>

<style>
  .shell {
    min-height: 100dvh;
    padding-left: var(--inset-left);
    padding-right: var(--inset-right);
    /* Place réservée en bas : barre de navigation (onglets) ou zone de gestes (écrans enfants). */
    --bottom-space: calc(var(--inset-bottom) + 24px);
    --snackbar-offset: 0px;
  }
  .shell.top-level {
    --bottom-space: calc(var(--navbar-h) + var(--inset-bottom) + 88px);
    --snackbar-offset: calc(var(--navbar-h) + 72px);
  }
  main {
    padding-bottom: var(--bottom-space);
  }

  /* Barre de navigation M3 (mobile) : 80 px, indicateur en pilule, icône pleine si active. */
  .nav {
    position: fixed;
    z-index: 10;
    left: 0;
    right: 0;
    bottom: 0;
    display: none;
    padding: 0 var(--inset-right) var(--inset-bottom) var(--inset-left);
    background: var(--md-surface-container);
    view-transition-name: navigation;
  }
  .top-level .nav {
    display: flex;
  }
  .nav a {
    flex: 1;
    height: var(--navbar-h);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 4px;
    color: var(--md-on-surface-variant);
    text-decoration: none;
  }
  .indicator {
    position: relative;
    width: 64px;
    height: 32px;
    border-radius: var(--md-shape-full);
    display: grid;
    place-items: center;
    transition: background-color var(--md-dur-short) linear;
  }
  .nav a.on .indicator {
    background: var(--md-secondary-container);
    color: var(--md-on-secondary-container);
  }
  .label {
    font: var(--md-label-medium);
  }
  .nav a.on .label {
    color: var(--md-on-surface);
    font-weight: 700;
  }
  .badge {
    position: absolute;
    top: 4px;
    right: 18px;
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--md-error);
  }

  /* Bouton d'action flottant étendu (FAB), au-dessus de la barre de navigation. */
  .fab {
    position: fixed;
    z-index: 9;
    right: calc(16px + var(--inset-right));
    bottom: calc(var(--navbar-h) + var(--inset-bottom) + 16px);
    height: 56px;
    padding: 0 20px 0 16px;
    gap: 12px;
    border: none;
    border-radius: var(--md-shape-lg);
    background: var(--md-primary-container);
    color: var(--md-on-primary-container);
    box-shadow: var(--md-elev-3);
    view-transition-name: fab;
  }
  .fab :global(.icon) {
    margin: 0;
  }
  .fab {
    transition:
      padding var(--md-dur-medium) var(--md-ease),
      gap var(--md-dur-medium) var(--md-ease);
  }
  .fab-label {
    display: inline-block;
    max-width: 8em;
    overflow: hidden;
    transition:
      max-width var(--md-dur-medium) var(--md-ease),
      opacity var(--md-dur-short) linear;
  }
  .fab.small {
    padding: 0 16px;
    gap: 0;
  }
  .fab.small .fab-label {
    max-width: 0;
    opacity: 0;
  }

  .scanning .nav,
  .scanning .fab {
    display: none !important;
  }

  /* Écrans larges (tablette, ordinateur) : rail de navigation à gauche, contenu centré. */
  @media (min-width: 600px) {
    .shell,
    .shell.top-level {
      --bottom-space: calc(var(--inset-bottom) + 96px);
      --snackbar-offset: 0px;
    }
    .nav {
      display: flex;
      top: 0;
      right: auto;
      width: calc(80px + var(--inset-left));
      flex-direction: column;
      justify-content: flex-start;
      gap: 12px;
      padding: calc(var(--inset-top) + 88px) 0 0 var(--inset-left);
      background: var(--md-surface);
    }
    .nav a {
      flex: none;
      height: 56px;
    }
    .content {
      margin-left: 80px;
    }
    main:not(.panes),
    .content > :global(*:not(.panes)) {
      max-width: 52rem;
      margin-left: auto;
      margin-right: auto;
    }
    /* Tablette et ordinateur : le FAB se place en tête du rail, sous forme d'icône. */
    .fab,
    .fab.small {
      top: calc(var(--inset-top) + 16px);
      bottom: auto;
      left: calc(var(--inset-left) + 12px);
      right: auto;
      width: 56px;
      padding: 0;
      gap: 0;
      box-shadow: none;
    }
    .fab .fab-label {
      max-width: 0;
      opacity: 0;
    }
    .nav {
      z-index: 8;
    }
  }

  /* Liste-détail : deux volets qui défilent chacun de leur côté. */
  .panes {
    display: grid;
    grid-template-columns: minmax(360px, 5fr) 7fr;
    height: 100dvh;
    padding-bottom: 0;
    max-width: 1600px;
    margin: 0 auto;
  }
  .list-pane,
  .detail-pane {
    overflow-y: auto;
    overscroll-behavior: contain;
    padding-bottom: var(--bottom-space);
  }
  .detail-pane {
    margin: 8px 8px 8px 0;
    border-radius: var(--md-shape-xl);
    background: var(--md-surface-container-low);
    --md-surface: var(--md-surface-container-low);
  }
  .detail-in {
    animation: detail-in var(--md-dur-medium) var(--md-ease-decel);
  }
  @keyframes detail-in {
    from {
      opacity: 0;
      transform: translateY(8px);
    }
  }
  .detail-empty {
    height: 100%;
    display: grid;
    place-content: center;
    justify-items: center;
    gap: 8px;
    color: var(--md-on-surface-variant);
    font: var(--md-body-large);
  }
</style>
