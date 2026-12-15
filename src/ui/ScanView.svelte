<script lang="ts">
  import { onDestroy, onMount } from 'svelte'
  import { normalizeIsbn } from '../core/isbn'
  import { ScanFilter } from '../core/scanFilter'
  import { deleteBook, quickAddIsbn, updateBook } from '../db/books'
  import { takeCoverPhoto } from '../lib/coverPhoto'
  import { enrich } from '../lib/enrich'
  import { success, warning } from '../lib/haptics'
  import { handleBack, setSystemBarsDark } from '../lib/native.svelte'
  import { applyTheme, getTheme } from '../lib/theme'
  import { replace, tab } from '../lib/router.svelte'
  import { forgetScanned, rememberScanned } from '../lib/scanSession.svelte'
  import Icon from './Icon.svelte'
  import { errorText, ScanError, startScanner, type ScannerHandle } from '../lib/scanner'
  import { library, ownerName } from '../lib/store.svelte'
  import { ME_ID } from '../core/types'
  import Menu from './Menu.svelte'

  type Entry = { id: string; kind: 'added' | 'duplicate'; at: number; elsewhere?: string[] }

  let video: HTMLVideoElement
  let handle = $state<ScannerHandle>()
  let error = $state('')
  let starting = $state(true)
  let entries = $state<Entry[]>([])
  let flash = $state<'added' | 'duplicate' | null>(null)
  let flashTimer: ReturnType<typeof setTimeout> | undefined
  const owned = (ids: string[] | undefined) => (ids ?? []).map((id) => ownerName(id)).join(', ')
  const dateFr = (t: number) => new Date(t).toLocaleDateString('fr-FR')
  let torch = $state(false)
  const filter = new ScanFilter(3000)

  const items = $derived(
    entries
      .map((e) => ({ ...e, book: library.allBooks.find((b) => b.id === e.id) }))
      .filter((e) => e.book),
  )
  const last = $derived(items[0])
  const addedCount = $derived(entries.filter((e) => e.kind === 'added').length)

  async function onCode(raw: string) {
    const isbn = filter.accept(raw)
    if (!isbn) return
    const r = await quickAddIsbn(isbn, normalizeIsbn, undefined, library.addOwner)
    if (r.status === 'invalid') return
    entries = [
      {
        id: r.book.id,
        kind: r.status,
        at: Date.now(),
        elsewhere: r.status === 'added' ? r.elsewhere : undefined,
      },
      ...entries.filter((e) => e.id !== r.book.id),
    ]
    if (r.status === 'added') {
      rememberScanned(r.book.id)
      success()
    } else warning()
    // Un doublon reste signalé plus longtemps, avec un libellé dans le cadre.
    flash = r.status
    clearTimeout(flashTimer)
    flashTimer = setTimeout(() => (flash = null), r.status === 'duplicate' ? 1600 : 350)
    if (r.status === 'added') void enrich(r.book)
  }

  // Photo de couverture enchaînée au scan : la caméra du scanner est libérée le temps de la photo.
  let photographing = $state(false)
  async function photoCover(id: string) {
    photographing = true
    await handle?.stop()
    handle = undefined
    try {
      const cover = await takeCoverPhoto()
      if (cover) {
        await updateBook(id, { coverUrl: cover })
        success()
      }
    } catch (e) {
      console.warn('[robliv] photo de couverture', e)
    }
    try {
      handle = await startScanner((raw) => void onCode(raw), video)
    } catch (e) {
      error = e instanceof ScanError ? e.message : `Caméra indisponible (${errorText(e)}).`
    }
    photographing = false
  }

  async function undo(id: string) {
    await deleteBook(id)
    forgetScanned(id)
    entries = entries.filter((e) => e.id !== id)
  }

  /** Fin de la session : retour à la Bibliothèque, où les ajouts sont présentés à part. */
  function finish() {
    tab('/')
  }

  onMount(async () => {
    // Fond caméra : icônes de la barre d'état en clair.
    setSystemBarsDark(true)
    try {
      handle = await startScanner((raw) => void onCode(raw), video)
    } catch (e) {
      error =
        e instanceof ScanError ? e.message : `Impossible de démarrer la caméra (${errorText(e)}).`
    } finally {
      starting = false
    }
  })

  onDestroy(() => {
    void handle?.stop()
    applyTheme(getTheme())
  })
</script>

<div class="scan-overlay">
  <video bind:this={video} class:hidden={!!error}></video>

  <div class="top">
    <button class="round" onclick={handleBack} aria-label="Fermer">
      <Icon name="close" />
    </button>
    <span class="counter">
      {addedCount} ajouté{addedCount > 1 ? 's' : ''}{library.addOwner !== ME_ID
        ? ` pour ${ownerName(library.addOwner)}`
        : ''}
    </span>
    <div class="top-actions">
      {#if library.owners.length > 1}
        <div class="owner-menu">
          <Menu
            icon="person"
            label="Propriétaire des livres scannés"
            value={library.addOwner}
            items={library.owners.map((o) => ({ value: o.id, label: o.name }))}
            onselect={(v) => (library.addOwner = v)}
          />
        </div>
      {/if}
      {#if handle?.toggleTorch}
        <button
          class="round"
          class:on={torch}
          onclick={() => {
            torch = !torch
            void handle?.toggleTorch?.()
          }}
          aria-label={torch ? 'Éteindre la lampe' : 'Allumer la lampe'}
          aria-pressed={torch}
        >
          <Icon name={torch ? 'torch-on' : 'torch-off'} />
        </button>
      {/if}
      <button class="round" onclick={() => replace('/ajouter')} aria-label="Saisir l’ISBN">
        <Icon name="keyboard" />
      </button>
    </div>
  </div>

  <div class="frame {flash ?? ''}" class:hidden={!!error}>
    {#if flash === 'duplicate'}<span class="frame-label">Déjà possédé</span>{/if}
  </div>

  {#if error}
    <div class="message">
      <p>{error}</p>
      <button class="primary" onclick={() => replace('/ajouter')}>Saisir l’ISBN</button>
    </div>
  {:else if starting}
    <div class="message"><p>Ouverture de la caméra…</p></div>
  {/if}

  <div class="panel">
    <div class="handle" aria-hidden="true"></div>
    {#if last}
      <div class="last" class:is-dup={last.kind === 'duplicate'}>
        <div class="text">
          {#if last.kind === 'duplicate'}<span class="badge">Déjà possédé</span>{/if}
          <strong>{last.book!.title || last.book!.isbn13}</strong>
          <span>
            {#if last.kind === 'duplicate'}
              Ajouté le {dateFr(last.book!.addedAt)}{last.book!.ownerId &&
              last.book!.ownerId !== ME_ID
                ? `, à ${ownerName(last.book!.ownerId)}`
                : ''}
            {:else if last.elsewhere?.length}
              Ajouté{library.addOwner !== ME_ID ? ` pour ${ownerName(library.addOwner)}` : ''} · déjà
              chez {owned(last.elsewhere)}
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
          <button class="text" onclick={() => undo(last.id)}>Annuler</button>
        {/if}
      </div>
      {#if last.kind === 'added' && !last.book!.coverUrl && last.book!.metaState !== 'pending'}
        <button class="tonal photo" disabled={photographing} onclick={() => photoCover(last.id)}>
          <Icon name="camera" size={18} />Photographier la couverture
        </button>
      {/if}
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
    <button class="primary done" onclick={finish}>
      <Icon name="check" size={18} />Terminé
    </button>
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
    padding: calc(8px + var(--inset-top)) 16px 8px;
  }
  .top-actions {
    display: flex;
    gap: 8px;
  }
  /* Le bouton du menu prend l'apparence des autres boutons ronds sur la caméra. */
  .owner-menu :global(.icon-button) {
    background: rgb(0 0 0 / 0.45);
    color: #fff;
  }
  .round {
    width: 48px;
    height: 48px;
    min-height: 0;
    padding: 0;
    border-radius: 50%;
    border: none;
    background: rgb(0 0 0 / 0.45);
    color: #fff;
  }
  .round :global(.icon) {
    margin: 0;
  }
  .round.on {
    background: #fff;
    color: #000;
  }
  .counter {
    background: rgb(0 0 0 / 0.45);
    padding: 6px 16px;
    border-radius: var(--md-shape-full);
    font: var(--md-label-large);
  }
  .frame {
    position: relative;
    margin: auto;
    width: min(80vw, 22rem);
    aspect-ratio: 2.2;
    border: 2px solid rgb(255 255 255 / 0.85);
    border-radius: var(--md-shape-lg);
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
  /* Feuille du bas M3 : coins de 28 px, poignée, surface-container-low. */
  .panel {
    position: relative;
    background: var(--md-surface-container-low);
    color: var(--md-on-surface);
    border-radius: var(--md-shape-xl) var(--md-shape-xl) 0 0;
    padding: 0 24px calc(16px + var(--inset-bottom));
    min-height: 120px;
  }
  .handle {
    width: 32px;
    height: 4px;
    border-radius: 2px;
    margin: 16px auto 16px;
    background: var(--md-on-surface-variant);
    opacity: 0.4;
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
    font: var(--md-title-medium);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .text span,
  .hint {
    color: var(--md-on-surface-variant);
    font: var(--md-body-medium);
    margin: 0;
  }
  ul {
    list-style: none;
    margin: 0.7rem 0 0;
    padding: 0.6rem 0 0;
    border-top: 1px solid var(--md-outline-variant);
    display: grid;
    gap: 0.25rem;
    font: var(--md-body-medium);
    color: var(--md-on-surface-variant);
  }
  li {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  li.dup::after {
    content: ' · déjà possédé';
  }
  .photo {
    margin: 4px 0 8px;
  }
  /* Action principale de la feuille : finir la session (pleine largeur, 48 dp). */
  .done {
    width: 100%;
    min-height: 48px;
    margin-top: 16px;
  }
  .frame {
    display: grid;
    place-items: center;
  }
  .frame-label,
  .badge {
    background: #f2c46d;
    color: #1c1b16;
    border-radius: var(--md-shape-full);
    font: var(--md-label-large);
  }
  .frame-label {
    padding: 8px 16px;
  }
  .badge {
    justify-self: start;
    padding: 2px 10px;
    margin-bottom: 4px;
  }
</style>
