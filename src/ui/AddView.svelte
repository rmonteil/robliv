<script lang="ts">
  import { normalizeIsbn } from '../core/isbn'
  import { addBook, quickAddIsbn } from '../db/books'
  import { autoAssignSeries } from '../db/series'
  import { enrich } from '../lib/enrich'
  import { go } from '../lib/router.svelte'
  import { library } from '../lib/store.svelte'
  import BookMeta from './BookMeta.svelte'
  import Cover from './Cover.svelte'

  type Entry = { id: string; kind: 'added' | 'duplicate' }

  let isbn = $state('')
  let message = $state('')
  let session = $state<Entry[]>([])
  let input: HTMLInputElement

  let title = $state('')
  let authors = $state('')

  // Les fiches de la session suivent la base en direct (titre qui arrive, etc.).
  const sessionBooks = $derived(
    session
      .map((e) => ({ ...e, book: library.books.find((b) => b.id === e.id) }))
      .filter((e) => e.book),
  )

  async function submitIsbn(e?: Event) {
    e?.preventDefault()
    if (!isbn.trim()) return
    const r = await quickAddIsbn(isbn, normalizeIsbn)
    if (r.status === 'invalid') {
      message = 'Code non reconnu comme ISBN.'
      input.select()
      return
    }
    message = ''
    isbn = ''
    session = [{ id: r.book.id, kind: r.status }, ...session.filter((s) => s.id !== r.book.id)]
    navigator.vibrate?.(r.status === 'added' ? 40 : [30, 60, 30])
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

<section>
  <a class="button primary scan" href="#/scanner">Scanner des codes-barres</a>
  <h2>Ajouter par ISBN</h2>
  <p class="hint">
    Tapez ou scannez l’ISBN : le livre est ajouté aussitôt, ses infos arrivent ensuite. Le champ
    reste prêt pour le suivant.
  </p>
  <form onsubmit={submitIsbn}>
    <!-- svelte-ignore a11y_autofocus -->
    <input
      bind:this={input}
      bind:value={isbn}
      inputmode="numeric"
      placeholder="978…"
      autocomplete="off"
      autofocus
      aria-label="ISBN"
    />
    <button class="primary" type="submit">Ajouter</button>
  </form>
  {#if message}<p class="error">{message}</p>{/if}

  {#if sessionBooks.length}
    <ul class="session">
      {#each sessionBooks as { book, kind } (book!.id)}
        <li>
          <a href="#/livre/{book!.id}">
            <Cover book={book!} size="sm" />
            <div class="text">
              <strong>{book!.title || book!.isbn13}</strong>
              <BookMeta book={book!} />
            </div>
            {#if kind === 'duplicate'}<span class="dup">Déjà possédé</span>{/if}
          </a>
        </li>
      {/each}
    </ul>
  {/if}

  <h2>Ajouter sans ISBN</h2>
  <form class="manual" onsubmit={submitManual}>
    <input bind:value={title} placeholder="Titre" aria-label="Titre" />
    <input
      bind:value={authors}
      placeholder="Auteurs, séparés par des virgules"
      aria-label="Auteurs"
    />
    <button type="submit" disabled={!title.trim()}>Créer la fiche</button>
  </form>
</section>

<style>
  .scan {
    display: block;
    text-align: center;
    margin-top: 1rem;
    padding: 0.9rem;
    font-weight: 600;
  }
  h2 {
    font-size: 1.05rem;
    margin: 1.5rem 0 0.3rem;
  }
  .hint {
    color: var(--muted);
    font-size: 0.85rem;
    margin: 0 0 0.8rem;
  }
  form {
    display: flex;
    gap: 0.5rem;
  }
  form input {
    flex: 1;
    min-width: 0;
  }
  .manual {
    flex-direction: column;
  }
  .error {
    color: #b4463a;
    font-size: 0.85rem;
  }
  .session {
    list-style: none;
    padding: 0;
    margin: 1rem 0;
    display: grid;
    gap: 0.2rem;
  }
  .session a {
    display: flex;
    align-items: center;
    gap: 0.8rem;
    padding: 0.45rem;
    border-radius: var(--radius);
    color: inherit;
    text-decoration: none;
  }
  .session a:hover {
    background: var(--accent-soft);
  }
  .text {
    flex: 1;
    min-width: 0;
    display: grid;
    font-size: 0.85rem;
  }
  .dup {
    font-size: 0.75rem;
    color: var(--accent);
  }
</style>
