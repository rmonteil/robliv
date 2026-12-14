<script lang="ts">
  import { normalizeIsbn } from '../core/isbn'
  import { ME_ID } from '../core/types'
  import { addBook, quickAddIsbn } from '../db/books'
  import { autoAssignSeries } from '../db/series'
  import { enrich } from '../lib/enrich'
  import { go, replace } from '../lib/router.svelte'
  import { library, ownerName } from '../lib/store.svelte'
  import { success, tick, warning } from '../lib/haptics'
  import BookMeta from './BookMeta.svelte'
  import Cover from './Cover.svelte'
  import Icon from './Icon.svelte'
  import TopAppBar from './TopAppBar.svelte'

  type Entry = { id: string; kind: 'added' | 'duplicate'; elsewhere?: string[] }

  let isbn = $state('')
  let message = $state('')
  let session = $state<Entry[]>([])
  let input: HTMLInputElement

  let title = $state('')
  let authors = $state('')

  // Les fiches de la session suivent la base en direct (titre qui arrive, etc.).
  const sessionBooks = $derived(
    session
      .map((e) => ({ ...e, book: library.allBooks.find((b) => b.id === e.id) }))
      .filter((e) => e.book),
  )

  async function submitIsbn(e?: Event) {
    e?.preventDefault()
    if (!isbn.trim()) return
    const r = await quickAddIsbn(isbn, normalizeIsbn, undefined, library.addOwner)
    if (r.status === 'invalid') {
      message = 'Code non reconnu comme ISBN.'
      input.select()
      return
    }
    message = ''
    isbn = ''
    session = [
      {
        id: r.book.id,
        kind: r.status,
        elsewhere: r.status === 'added' ? r.elsewhere : undefined,
      },
      ...session.filter((s) => s.id !== r.book.id),
    ]
    if (r.status === 'added') success()
    else warning()
    if (r.status === 'added') void enrich(r.book)
    input.focus()
  }

  // Un ISBN-13 complet et valide s'ajoute sans attendre Entrée.
  $effect(() => {
    const digits = isbn.replace(/[^0-9]/g, '')
    if (digits.length === 13 && normalizeIsbn(digits)) void submitIsbn()
  })

  async function submitManual(e: Event) {
    e.preventDefault()
    if (!title.trim()) return
    const book = await addBook({
      ...(library.addOwner !== ME_ID && { ownerId: library.addOwner }),
      title: title.trim(),
      authors: authors
        .split(',')
        .map((a) => a.trim())
        .filter(Boolean),
    })
    await autoAssignSeries(book.id)
    go(`/livre/${book.id}`)
  }
</script>

<TopAppBar back title="Ajouter un livre">
  {#snippet actions()}
    <button
      class="icon-button"
      onclick={() => replace('/scanner')}
      aria-label="Scanner"
      title="Scanner"
    >
      <Icon name="scan" />
    </button>
  {/snippet}
</TopAppBar>

{#if library.owners.length > 1}
  <div class="chips" role="radiogroup" aria-label="Livres ajoutés pour">
    {#each library.owners as o (o.id)}
      <button
        class="chip"
        role="radio"
        aria-checked={library.addOwner === o.id}
        class:on={library.addOwner === o.id}
        onclick={() => {
          tick()
          library.addOwner = o.id
        }}
      >
        {#if library.addOwner === o.id}<Icon name="check" size={18} />{/if}{o.id === ME_ID
          ? o.name
          : `Pour ${o.name}`}
      </button>
    {/each}
  </div>
{/if}

<section class="page">
  <h2>Par ISBN</h2>
  <p class="supporting-text">
    Tapez l’ISBN : le livre est ajouté aussitôt, ses infos arrivent ensuite. Le champ reste prêt
    pour le suivant.
  </p>
  <form onsubmit={submitIsbn}>
    <label class="field grow">
      <span>ISBN</span>
      <!-- svelte-ignore a11y_autofocus -->
      <input
        bind:this={input}
        bind:value={isbn}
        inputmode="numeric"
        enterkeyhint="done"
        placeholder="978…"
        autocomplete="off"
        autofocus
      />
    </label>
    <button class="primary" type="submit">Ajouter</button>
  </form>
  {#if message}<p class="error-text">{message}</p>{/if}
</section>

{#if sessionBooks.length}
  <ul class="list session">
    {#each sessionBooks as { book, kind, elsewhere } (book!.id)}
      <li>
        <a class="list-item ripple" href="#/livre/{book!.id}">
          <Cover book={book!} size="sm" />
          <div class="text">
            <span class="headline">{book!.title || book!.isbn13}</span>
            <span class="supporting"><BookMeta book={book!} /></span>
          </div>
          {#if kind === 'duplicate'}<span class="trailing dup">Déjà possédé</span>
          {:else if elsewhere?.length}<span class="trailing">
              Aussi chez {elsewhere.map((o) => ownerName(o)).join(', ')}
            </span>{/if}
        </a>
      </li>
    {/each}
  </ul>
{/if}

<section class="page">
  <h2>Sans ISBN</h2>
  <form class="manual" onsubmit={submitManual}>
    <label class="field">
      <span>Titre</span>
      <input bind:value={title} enterkeyhint="next" />
    </label>
    <label class="field">
      <span>Auteurs, séparés par des virgules</span>
      <input bind:value={authors} enterkeyhint="done" />
    </label>
    <button class="tonal" type="submit" disabled={!title.trim()}>Créer la fiche</button>
  </form>
</section>

<style>
  .chips {
    display: flex;
    gap: 8px;
    padding: 8px var(--gutter) 0;
    overflow-x: auto;
    scrollbar-width: none;
  }
  .chip {
    flex: none;
  }
  h2 {
    font: var(--md-title-medium);
    margin: 16px 0 4px;
  }
  .supporting-text {
    margin: 0 0 16px;
  }
  form {
    display: flex;
    gap: 12px;
    align-items: flex-end;
  }
  form > button {
    height: 56px;
  }
  .grow {
    flex: 1;
    min-width: 0;
  }
  .manual {
    flex-direction: column;
    align-items: stretch;
  }
  .manual button {
    align-self: flex-end;
    height: 40px;
  }
  .error-text {
    margin: 8px 0 0;
  }
  .session {
    margin: 16px 0;
  }
  .dup {
    color: var(--md-primary);
  }
</style>
