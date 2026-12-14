<script lang="ts">
  import { fold } from '../core/search'
  import { formatRanges, missingNumbers } from '../core/series'
  import { redetectAll } from '../db/series'
  import { library } from '../lib/store.svelte'
  import Cover from './Cover.svelte'

  let query = $state('')
  let running = $state(false)
  let message = $state('')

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
        }
      })
      .filter((r) => r.books.length)
      .sort((a, b) => fold(a.series.name).localeCompare(fold(b.series.name), 'fr'))
  })

  async function redetect() {
    running = true
    const n = await redetectAll()
    running = false
    message = `${n} livre${n > 1 ? 's' : ''} rattaché${n > 1 ? 's' : ''} à une série.`
  }
</script>

<section>
  <div class="toolbar">
    <input type="search" bind:value={query} placeholder="Rechercher une série…" />
  </div>

  {#if library.ready && rows.length === 0 && !query}
    <div class="empty">
      <p>Aucune série pour l’instant.</p>
      <p class="muted">
        Les séries se créent toutes seules quand vous ajoutez des tomes (BD, mangas, sagas).
      </p>
    </div>
  {:else}
    <p class="count">{rows.length} série{rows.length > 1 ? 's' : ''}</p>
    <ul>
      {#each rows as row (row.series.id)}
        <li>
          <a href="#/serie/{row.series.id}">
            <div class="covers">
              {#each row.books.slice(0, 3) as book (book.id)}
                <Cover {book} size="sm" />
              {/each}
            </div>
            <div class="text">
              <strong>{row.series.name}</strong>
              <span class="muted">
                {row.books.length} tome{row.books.length > 1 ? 's' : ''}{row.owned
                  ? ` · ${row.owned}`
                  : ''}
              </span>
              {#if row.missing.length}
                <span class="missing">Manque {formatRanges(row.missing)}</span>
              {/if}
            </div>
            {#if row.toConfirm}<span class="flag">À confirmer</span>{/if}
          </a>
        </li>
      {/each}
    </ul>
  {/if}

  <div class="footer">
    <button onclick={redetect} disabled={running}>
      {running ? 'Détection…' : 'Relancer la détection des séries'}
    </button>
    {#if message}<span class="muted">{message}</span>{/if}
  </div>
</section>

<style>
  .toolbar {
    padding: 0.75rem 0 0.5rem;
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
  li a {
    display: flex;
    gap: 0.9rem;
    align-items: center;
    padding: 0.6rem 0.4rem;
    border-radius: var(--radius);
    color: inherit;
    text-decoration: none;
  }
  li a:hover {
    background: var(--accent-soft);
  }
  .covers {
    display: flex;
    width: 5.2rem;
    flex: none;
  }
  .covers :global(.cover + .cover) {
    margin-left: -1.5rem;
  }
  .text {
    flex: 1;
    min-width: 0;
    display: grid;
    gap: 0.1rem;
    font-size: 0.85rem;
  }
  .text strong {
    font-size: 0.95rem;
  }
  .muted {
    color: var(--muted);
  }
  .missing {
    color: var(--accent);
    font-size: 0.8rem;
  }
  .flag {
    font-size: 0.75rem;
    color: var(--accent);
    white-space: nowrap;
  }
  .empty {
    text-align: center;
    padding: 3rem 1rem;
  }
  .footer {
    margin-top: 2rem;
    display: flex;
    gap: 0.8rem;
    align-items: center;
    flex-wrap: wrap;
    font-size: 0.85rem;
  }
</style>
