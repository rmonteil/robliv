<script lang="ts">
  import { onMount } from 'svelte'
  import { startUpdateChecks } from './lib/appUpdate.svelte'
  import { enrichPending } from './lib/enrich'
  import { route } from './lib/router.svelte'
  import { startSync, sync } from './lib/sync.svelte'
  import AddView from './ui/AddView.svelte'
  import BookView from './ui/BookView.svelte'
  import Library from './ui/Library.svelte'
  import ScanView from './ui/ScanView.svelte'
  import SeriesDetail from './ui/SeriesDetail.svelte'
  import SeriesList from './ui/SeriesList.svelte'
  import SettingsView from './ui/SettingsView.svelte'
  import UpdateBanner from './ui/UpdateBanner.svelte'

  const bookId = $derived(route.path.match(/^\/livre\/(.+)$/)?.[1])
  const routes: Record<string, string> = {
    '/scanner': 'scan',
    '/ajouter': 'add',
    '/reglages': 'settings',
    '/series': 'series',
  }
  const seriesId = $derived(route.path.match(/^\/serie\/(.+)$/)?.[1])
  const section = $derived(bookId ? 'book' : seriesId ? 'serie' : (routes[route.path] ?? 'library'))

  onMount(() => {
    void enrichPending()
    startUpdateChecks()
    startSync()
  })
</script>

<div class="shell">
  <nav>
    <a class="brand" href="#/">Robliv</a>
    <div class="links">
      <a href="#/" class:on={section === 'library' || section === 'book'}>Bibliothèque</a>
      <a href="#/series" class:on={section === 'series' || section === 'serie'}>Séries</a>
      <a href="#/ajouter" class:on={section === 'add' || section === 'scan'}>Ajouter</a>
      <a href="#/reglages" class:on={section === 'settings'} aria-label="Réglages" title="Réglages">
        ⚙{#if sync.connected && (sync.status === 'error' || sync.status === 'needs-auth')}<span
            class="alert"
            title="Synchronisation à vérifier"
          ></span>{/if}
      </a>
    </div>
  </nav>

  <UpdateBanner />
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
    {:else if section === 'settings'}
      <SettingsView />
    {:else}
      <Library />
    {/if}
  </main>
</div>

<style>
  .alert {
    display: inline-block;
    width: 0.45rem;
    height: 0.45rem;
    border-radius: 50%;
    background: #d9822b;
    margin-left: 0.15rem;
    vertical-align: super;
  }
  .shell {
    max-width: 52rem;
    margin: 0 auto;
    padding: 0 1rem calc(2rem + env(safe-area-inset-bottom));
  }
  nav {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: calc(0.8rem + env(safe-area-inset-top)) 0 0.4rem;
    gap: 1rem;
  }
  .brand {
    font-weight: 700;
    font-size: 1.2rem;
    letter-spacing: -0.02em;
    color: var(--fg);
    text-decoration: none;
  }
  .links {
    display: flex;
    gap: 0.2rem;
  }
  .links a {
    padding: 0.35rem 0.7rem;
    border-radius: 999px;
    color: var(--muted);
    text-decoration: none;
    font-size: 0.9rem;
  }
  @media (max-width: 420px) {
    .links a {
      padding: 0.35rem 0.5rem;
      font-size: 0.85rem;
    }
  }
  .links a.on {
    color: var(--accent);
    background: var(--accent-soft);
  }
</style>
