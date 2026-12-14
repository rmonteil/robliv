<script lang="ts">
  import { onDestroy, onMount } from 'svelte'
  import { normalizeIsbn } from '../core/isbn'
  import { ScanFilter } from '../core/scanFilter'
  import { deleteBook, quickAddIsbn } from '../db/books'
  import { enrich } from '../lib/enrich'
  import { go } from '../lib/router.svelte'
  import { errorText, ScanError, startScanner, type ScannerHandle } from '../lib/scanner'
  import { library } from '../lib/store.svelte'

  type Entry = { id: string; kind: 'added' | 'duplicate'; at: number }

  let video: HTMLVideoElement
  let handle = $state<ScannerHandle>()
  let error = $state('')
  let starting = $state(true)
  let entries = $state<Entry[]>([])
  let flash = $state<'added' | 'duplicate' | null>(null)
  const filter = new ScanFilter(3000)

  const items = $derived(
    entries
      .map((e) => ({ ...e, book: library.books.find((b) => b.id === e.id) }))
      .filter((e) => e.book),
  )
  const last = $derived(items[0])
  const addedCount = $derived(entries.filter((e) => e.kind === 'added').length)

  async function onCode(raw: string) {
    const isbn = filter.accept(raw)
    if (!isbn) return
    const r = await quickAddIsbn(isbn, normalizeIsbn)
    if (r.status === 'invalid') return
    entries = [
      { id: r.book.id, kind: r.status, at: Date.now() },
      ...entries.filter((e) => e.id !== r.book.id),
    ]
    navigator.vibrate?.(r.status === 'added' ? 60 : [40, 80, 40])
    flash = r.status
    setTimeout(() => (flash = null), 350)
    if (r.status === 'added') void enrich(r.book)
  }

  async function undo(id: string) {
    await deleteBook(id)
    entries = entries.filter((e) => e.id !== id)
  }

  onMount(async () => {
    try {
      handle = await startScanner((raw) => void onCode(raw), video)
    } catch (e) {
      error =
        e instanceof ScanError ? e.message : `Impossible de démarrer la caméra (${errorText(e)}).`
    } finally {
      starting = false
    }
  })

  onDestroy(() => void handle?.stop())
</script>

<div class="scan-overlay">
  <video bind:this={video} class:hidden={!!error}></video>

  <div class="top">
    <button class="round" onclick={() => go(addedCount ? '/' : '/ajouter')} aria-label="Fermer">
      ✕
    </button>
    <span class="counter">
      {addedCount} ajouté{addedCount > 1 ? 's' : ''}
    </span>
    {#if handle?.toggleTorch}
      <button class="round" onclick={() => handle?.toggleTorch?.()} aria-label="Lampe">☀</button>
    {/if}
  </div>

  <div class="frame {flash ?? ''}" class:hidden={!!error}></div>

  {#if error}
    <div class="message">
      <p>{error}</p>
      <a class="button primary" href="#/ajouter">Saisir l’ISBN</a>
    </div>
  {:else if starting}
    <div class="message"><p>Ouverture de la caméra…</p></div>
  {/if}

  <div class="panel">
    {#if last}
      <div class="last">
        <div class="text">
          <strong>{last.book!.title || last.book!.isbn13}</strong>
          <span>
            {#if last.kind === 'duplicate'}
              Déjà dans la bibliothèque
            {:else if last.book!.metaState === 'pending'}
              Recherche des infos…
            {:else if last.book!.metaState === 'not-found'}
              Ajouté, infos à compléter
            {:else}
              {last.book!.authors.join(', ')}
            {/if}
          </span>
        </div>
        {#if last.kind === 'added'}
          <button onclick={() => undo(last.id)}>Annuler</button>
        {/if}
      </div>
      {#if items.length > 1}
        <ul>
          {#each items.slice(1, 6) as item (item.id)}
            <li class:dup={item.kind === 'duplicate'}>
              {item.book!.title || item.book!.isbn13}
            </li>
          {/each}
          {#if items.length > 6}<li class="more">et {items.length - 6} autres</li>{/if}
        </ul>
      {/if}
    {:else if !error}
      <p class="hint">Visez le code-barre au dos du livre. Les livres s’ajoutent à la chaîne.</p>
    {/if}
  </div>
</div>

<style>
  .scan-overlay {
    position: fixed;
    inset: 0;
    z-index: 10;
    background: #000;
    color: #fff;
    display: flex;
    flex-direction: column;
  }
  /* Sur Android, la caméra est rendue derrière la WebView : tout doit être transparent. */
  :global(html.native-scanning),
  :global(html.native-scanning body) {
    background: transparent !important;
  }
  :global(html.native-scanning) .scan-overlay {
    background: transparent;
  }
  :global(html.native-scanning) video {
    display: none;
  }
  video {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .hidden {
    display: none;
  }
  .top {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: calc(0.8rem + env(safe-area-inset-top)) 1rem 0.8rem;
  }
  .round {
    width: 2.6rem;
    height: 2.6rem;
    padding: 0;
    border-radius: 50%;
    border: none;
    background: rgb(0 0 0 / 0.45);
    color: #fff;
    font-size: 1.1rem;
  }
  .counter {
    background: rgb(0 0 0 / 0.45);
    padding: 0.35rem 0.9rem;
    border-radius: 999px;
    font-size: 0.9rem;
  }
  .frame {
    position: relative;
    margin: auto;
    width: min(80vw, 22rem);
    aspect-ratio: 2.2;
    border: 2px solid rgb(255 255 255 / 0.85);
    border-radius: 14px;
    box-shadow: 0 0 0 100vmax rgb(0 0 0 / 0.35);
    transition: border-color 0.15s;
  }
  .frame.added {
    border-color: #8fd19e;
  }
  .frame.duplicate {
    border-color: #f2c46d;
  }
  .message {
    position: relative;
    margin: auto;
    padding: 1.5rem;
    text-align: center;
    display: grid;
    gap: 1rem;
    justify-items: center;
  }
  .panel {
    position: relative;
    background: var(--bg);
    color: var(--fg);
    border-radius: 18px 18px 0 0;
    padding: 1rem 1.2rem calc(1rem + env(safe-area-inset-bottom));
    min-height: 6rem;
  }
  .last {
    display: flex;
    align-items: center;
    gap: 0.8rem;
  }
  .text {
    flex: 1;
    min-width: 0;
    display: grid;
    gap: 0.1rem;
  }
  .text strong {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .text span,
  .hint {
    color: var(--muted);
    font-size: 0.85rem;
    margin: 0;
  }
  ul {
    list-style: none;
    margin: 0.7rem 0 0;
    padding: 0.6rem 0 0;
    border-top: 1px solid color-mix(in srgb, var(--fg) 10%, transparent);
    display: grid;
    gap: 0.25rem;
    font-size: 0.85rem;
    color: var(--muted);
  }
  li {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  li.dup::after {
    content: ' · déjà possédé';
  }
</style>
