<script lang="ts" module>
  /** Recherche gardée le temps de la session : revenir d'un sous-menu retrouve les résultats. */
  let query = $state('')
</script>

<script lang="ts">
  import { locationsOf } from '../core/locations'
  import { searchSettings } from '../core/settingsSearch'
  import { monthly } from '../lib/monthlyRecap.svelte'
  import { volumeCheck } from '../lib/newVolumes.svelte'
  import { library } from '../lib/store.svelte'
  import { sync } from '../lib/sync.svelte'
  import { getTheme } from '../lib/theme'
  import { Capacitor } from '@capacitor/core'
  import Icon from './Icon.svelte'
  import TopAppBar from './TopAppBar.svelte'
  import { THEMES } from './settings/AppearanceSettings.svelte'
  import { getShowMissingDefault } from '../lib/seriesView.svelte'
  import { ENTRIES, GROUPS, groupTitle, type GroupId } from './settings/catalog'
  import { SYNC_STATUS } from './settings/SyncSettings.svelte'

  const native = Capacitor.isNativePlatform()
  const plural = (n: number, w: string, many = `${w}s`) => `${n} ${n > 1 ? many : w}`

  /** Résumé sous chaque sous-menu, comme dans les Paramètres d'Android. */
  const summaries = $derived.by((): Record<GroupId, string> => {
    const places = locationsOf(library.allBooks).length
    const notifs = [
      native && monthly.enabled ? 'Bilan mensuel' : '',
      volumeCheck.enabled ? 'nouveaux tomes' : '',
    ].filter(Boolean)
    const n = library.allBooks.length
    return {
      apparence: `Thème : ${THEMES.find((t) => t.value === getTheme())?.label ?? ''} · tomes manquants ${getShowMissingDefault() ? 'affichés' : 'cachés'}`,
      proprietaires:
        library.owners.length > 1
          ? `Affichés par défaut : ${library.owners
              .filter((o) => library.defaultOwners.includes(o.id))
              .map((o) => o.name)
              .join(', ')}`
          : 'Livres de vos proches, enfants…',
      lieux: places ? plural(places, 'lieu', 'lieux') : 'Où se trouvent vos livres',
      notifications: notifs.length
        ? notifs.join(', ').replace(/^./, (c) => c.toUpperCase())
        : 'Aucune activée',
      synchronisation: !sync.available
        ? 'Non disponible sur cette version'
        : sync.connected
          ? `Google Drive : ${SYNC_STATUS[sync.status] ?? ''}`
          : 'Google Drive : non connecté',
      sauvegarde: `${plural(n, 'livre')} · exporter, importer, Libib`,
      'a-propos': 'Confidentialité, sources des infos livres',
    }
  })
  const syncAlert = $derived(
    sync.connected && (sync.status === 'error' || sync.status === 'needs-auth'),
  )

  const results = $derived(searchSettings(ENTRIES, query, groupTitle))
  const hrefOf = (group: string) => (group === 'stats' ? '#/stats' : `#/reglages/${group}`)
</script>

<TopAppBar>
  <label class="search">
    <Icon name="search" />
    <input type="search" bind:value={query} placeholder="Rechercher dans les réglages" />
    {#if query}
      <button class="icon-button" aria-label="Effacer la recherche" onclick={() => (query = '')}>
        <Icon name="close" />
      </button>
    {/if}
  </label>
</TopAppBar>

<section>
  {#if query.trim()}
    {#if results.length}
      <ul class="list">
        {#each results as r (r.group + r.label)}
          {@const g = GROUPS.find((x) => x.id === r.group)}
          <li>
            <a class="list-item ripple" href={hrefOf(r.group)}>
              <Icon name={g?.icon ?? 'stats'} />
              <span class="text">
                <span class="headline">{r.label}</span>
                <span class="supporting">{g ? `Réglages › ${g.title}` : 'Réglages'}</span>
              </span>
            </a>
          </li>
        {/each}
      </ul>
    {:else}
      <div class="empty">
        <Icon name="search" size={48} />
        <p class="headline">Aucun réglage trouvé</p>
        <p class="supporting-text">Essayez un autre mot : thème, propriétaire, export…</p>
      </div>
    {/if}
  {:else}
    <!-- Ordre façon Android : réglages d'usage, puis données, Statistiques et À propos en bas. -->
    <ul class="list groups">
      {#each GROUPS as g (g.id)}
        {#if g.id === 'a-propos'}
          <li>
            <a class="list-item ripple" href="#/stats">
              <span class="badge"><Icon name="stats" /></span>
              <span class="text">
                <span class="headline">Statistiques</span>
                <span class="supporting">Lus, pages, auteurs, séries, ajouts par mois</span>
              </span>
            </a>
          </li>
        {/if}
        <li>
          <a class="list-item ripple" href="#/reglages/{g.id}">
            <span class="badge"><Icon name={g.icon} /></span>
            <span class="text">
              <span class="headline">{g.title}</span>
              <span class="supporting" class:alert={g.id === 'synchronisation' && syncAlert}>
                {summaries[g.id]}
              </span>
            </span>
          </a>
        </li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  .search {
    flex: 1;
    min-width: 0;
    height: 56px;
    margin: 0 12px 0 -4px;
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
    padding: 0 16px 0 8px;
    background: none;
    box-shadow: none;
  }
  .search input::-webkit-search-cancel-button {
    display: none;
  }
  .groups {
    padding-top: 8px;
  }
  .groups .list-item {
    min-height: 72px;
  }
  .groups .supporting {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  /* Icône de groupe dans un disque teinté, comme les Paramètres d'un Pixel. */
  .badge {
    flex: none;
    width: 40px;
    height: 40px;
    display: grid;
    place-items: center;
    border-radius: var(--md-shape-full);
    background: var(--md-secondary-container);
    color: var(--md-on-secondary-container);
  }
  .alert {
    color: var(--md-error);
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
</style>
