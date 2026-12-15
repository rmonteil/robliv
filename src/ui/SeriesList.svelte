<script lang="ts">
  import { fold } from '../core/search'
  import { formatRanges, missingNumbers } from '../core/series'
  import { pendingVolumes } from '../core/newVolumes'
  import { redetectAll } from '../db/series'
  import { library } from '../lib/store.svelte'
  import { showSnackbar } from '../lib/snackbar.svelte'
  import Cover from './Cover.svelte'
  import Icon from './Icon.svelte'
  import OwnerFilter from './OwnerFilter.svelte'
  import TopAppBar from './TopAppBar.svelte'

  let query = $state('')
  let running = $state(false)

  const rows = $derived.by(() => {
    const q = fold(query.trim())
    return library.series
      .filter((s) => !q || fold(s.name).includes(q))
      .map((s) => {
        const books = library.books
          .filter((b) => b.seriesId === s.id)
          .sort((a, b) => (a.seriesNumber ?? 999) - (b.seriesNumber ?? 999))
        const numbers = books.map((b) => b.seriesNumber)
        return {
          series: s,
          books,
          owned: formatRanges(numbers.filter((n): n is number => n !== undefined)),
          missing: missingNumbers(numbers, s.totalVolumes),
          toConfirm: books.some((b) => b.seriesToConfirm),
          fresh: pendingVolumes(s, library.allBooks),
        }
      })
      .filter((r) => r.books.length)
      .sort((a, b) => fold(a.series.name).localeCompare(fold(b.series.name), 'fr'))
  })

  async function redetect() {
    running = true
    const n = await redetectAll()
    running = false
    showSnackbar(`${n} livre${n > 1 ? 's' : ''} rattaché${n > 1 ? 's' : ''} à une série`)
  }
</script>

<TopAppBar>
  <label class="search">
    <Icon name="search" />
    <input type="search" bind:value={query} placeholder="Rechercher une série" />
  </label>
</TopAppBar>

<section>
  {#if library.owners.length > 1 && library.series.length}
    <div class="chips" role="group" aria-label="Filtres"><OwnerFilter /></div>
  {/if}
  {#if library.ready && rows.length === 0 && !query}
    <div class="empty">
      <Icon name="series" size={48} />
      <p class="headline">Aucune série pour l’instant</p>
      <p class="supporting-text">
        Les séries se créent toutes seules quand vous ajoutez des tomes (BD, mangas, sagas).
      </p>
    </div>
  {:else}
    <p class="count">{rows.length} série{rows.length > 1 ? 's' : ''}</p>
    <ul class="list">
      {#each rows as row (row.series.id)}
        <li>
          <a class="list-item ripple" href="#/serie/{row.series.id}">
            <!-- Pile de tomes : le premier devant, les suivants décalés derrière. -->
            <div class="covers">
              {#each row.books.slice(0, 3).reverse() as book, i (book.id)}
                <span class="stack" style:--i={Math.min(row.books.length, 3) - 1 - i}>
                  <Cover {book} size="sm" />
                </span>
              {/each}
            </div>
            <div class="text">
              <span class="headline">{row.series.name}</span>
              <span class="supporting">
                {row.books.length} tome{row.books.length > 1 ? 's' : ''}{row.owned
                  ? ` · ${row.owned}`
                  : ''}
              </span>
              {#if row.missing.length}
                <span class="missing">Manque {formatRanges(row.missing)}</span>
              {/if}
            </div>
            {#if row.fresh.length}
              <span class="trailing new">
                Tome {row.fresh.map((v) => v.number).join(', ')} paru
              </span>
            {:else if row.toConfirm}<span class="trailing flag">À confirmer</span>{/if}
          </a>
        </li>
      {/each}
    </ul>
  {/if}

  <div class="footer">
    <button class="text" onclick={redetect} disabled={running}>
      <Icon name="sync" size={18} />
      {running ? 'Détection…' : 'Relancer la détection des séries'}
    </button>
  </div>
</section>

<style>
  .chips {
    display: flex;
    gap: 8px;
    padding: 8px var(--gutter) 0;
  }
  .new {
    padding: 4px 8px;
    border-radius: var(--md-shape-sm);
    background: var(--md-tertiary-container);
    color: var(--md-on-tertiary-container);
    font: var(--md-label-medium);
  }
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
  .count {
    font: var(--md-label-medium);
    color: var(--md-on-surface-variant);
    margin: 8px var(--gutter) 4px;
  }
  .list-item {
    min-height: 88px;
  }
  .covers {
    position: relative;
    width: 64px;
    height: 72px;
    flex: none;
  }
  .stack {
    position: absolute;
    top: calc(var(--i) * 3px);
    left: calc(var(--i) * 8px);
    filter: brightness(calc(1 - var(--i) * 0.12));
  }
  .missing {
    font: var(--md-body-medium);
    color: var(--md-primary);
  }
  .flag {
    color: var(--md-primary);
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
  .footer {
    margin: 24px 8px 0;
  }
</style>
