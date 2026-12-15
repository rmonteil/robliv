import { ulid } from 'ulid'
import { stampReadAt } from '../core/monthlyRecap'
import { ME_ID, type Book, type BookMetadata } from '../core/types'
import { db as defaultDb, type RoblivDB } from './db'

export type NewBook = Partial<Omit<Book, 'id' | 'updatedAt' | 'deleted'>>

function now(): number {
  return Date.now()
}

async function touch(db: RoblivDB, id: string, at: number): Promise<void> {
  await db.outbox.put({ key: `books:${id}`, table: 'books', recordId: id, at })
}

/** Livres visibles (non supprimés). */
export async function listBooks(db: RoblivDB = defaultDb): Promise<Book[]> {
  return (await db.books.toArray()).filter((b) => !b.deleted)
}

export async function getBook(id: string, db: RoblivDB = defaultDb): Promise<Book | undefined> {
  const b = await db.books.get(id)
  return b && !b.deleted ? b : undefined
}

/** Livre déjà présent avec cet ISBN ; avec `ownerId`, seulement chez ce propriétaire. */
export async function findByIsbn(
  isbn13: string,
  db: RoblivDB = defaultDb,
  ownerId?: string,
): Promise<Book | undefined> {
  const found = await db.books.where('isbn13').equals(isbn13).toArray()
  return found.find(
    (b) => !b.deleted && (ownerId === undefined || (b.ownerId ?? ME_ID) === ownerId),
  )
}

export async function addBook(input: NewBook, db: RoblivDB = defaultDb): Promise<Book> {
  const at = now()
  const book: Book = {
    title: '',
    authors: [],
    status: 'to-read',
    metaState: 'manual',
    ...input,
    id: ulid(),
    addedAt: input.addedAt ?? at,
    updatedAt: at,
    deleted: false,
  }
  await db.transaction('rw', db.books, db.outbox, async () => {
    await db.books.add(book)
    await touch(db, book.id, at)
  })
  return book
}

export async function updateBook(
  id: string,
  changes: Partial<Omit<Book, 'id' | 'addedAt'>>,
  db: RoblivDB = defaultDb,
): Promise<Book | undefined> {
  const at = now()
  return db.transaction('rw', db.books, db.outbox, async () => {
    const current = await db.books.get(id)
    if (!current) return undefined
    const next: Book = { ...current, ...stampReadAt(current, changes, at), id, updatedAt: at }
    await db.books.put(next)
    await touch(db, id, at)
    return next
  })
}

/** Mémorise une couverture trouvée à l'affichage, sans toucher à une couverture déjà choisie. */
export async function rememberCover(
  id: string,
  url: string,
  db: RoblivDB = defaultDb,
): Promise<void> {
  const current = await db.books.get(id)
  if (!current || current.coverUrl === url) return
  // Une couverture existante qui charge n'est jamais remplacée : on n'arrive ici que si elle a échoué.
  await updateBook(id, { coverUrl: url }, db)
}

/**
 * Modifie plusieurs livres d'un coup (actions groupées). Renvoie leur état d'avant,
 * pour pouvoir annuler avec restoreBooks().
 */
export async function updateBooks(
  ids: string[],
  changes: Partial<Omit<Book, 'id' | 'addedAt'>>,
  db: RoblivDB = defaultDb,
): Promise<Book[]> {
  const at = now()
  return db.transaction('rw', db.books, db.outbox, async () => {
    const before = (await db.books.bulkGet(ids)).filter((b): b is Book => !!b)
    await db.books.bulkPut(
      before.map((b) => ({ ...b, ...stampReadAt(b, changes, at), id: b.id, updatedAt: at })),
    )
    for (const b of before) await touch(db, b.id, at)
    return before
  })
}

/**
 * Donne un nouveau titre à plusieurs livres (harmonisation d'une série). Renvoie leur état
 * d'avant, pour pouvoir annuler avec restoreBooks().
 */
export async function renameBooks(
  titles: { id: string; title: string }[],
  db: RoblivDB = defaultDb,
): Promise<Book[]> {
  const at = now()
  const next = new Map(titles.map((t) => [t.id, t.title.trim()]))
  return db.transaction('rw', db.books, db.outbox, async () => {
    const before = (await db.books.bulkGet([...next.keys()])).filter(
      (b): b is Book => !!b && !!next.get(b.id) && next.get(b.id) !== b.title,
    )
    await db.books.bulkPut(before.map((b) => ({ ...b, title: next.get(b.id)!, updatedAt: at })))
    for (const b of before) await touch(db, b.id, at)
    return before
  })
}

/** Remet des livres dans l'état capturé par updateBooks() (bouton « Annuler »). */
export async function restoreBooks(before: Book[], db: RoblivDB = defaultDb): Promise<void> {
  const at = now()
  await db.transaction('rw', db.books, db.outbox, async () => {
    await db.books.bulkPut(before.map((b) => ({ ...b, updatedAt: at })))
    for (const b of before) await touch(db, b.id, at)
  })
}

/** Suppression douce : l'enregistrement reste pour propager la suppression à la sync. */
export async function deleteBook(id: string, db: RoblivDB = defaultDb): Promise<void> {
  await updateBook(id, { deleted: true }, db)
}

/**
 * Applique des métadonnées trouvées en ligne sans écraser ce que l'utilisateur
 * a déjà saisi : seuls les champs vides sont remplis.
 */
export async function applyMetadata(
  id: string,
  meta: BookMetadata | null,
  sources: string[],
  db: RoblivDB = defaultDb,
): Promise<Book | undefined> {
  const current = await db.books.get(id)
  if (!current) return undefined
  if (!meta) return updateBook(id, { metaState: 'not-found', metaFetchedAt: now() }, db)
  const changes: Partial<Book> = {
    metaState: 'found',
    metaSources: sources,
    metaFetchedAt: now(),
  }
  const fill = <K extends keyof BookMetadata>(key: K) => {
    const value = meta[key]
    const existing = current[key]
    const empty =
      existing === undefined || existing === '' || (Array.isArray(existing) && !existing.length)
    if (value !== undefined && empty) (changes as BookMetadata)[key] = value
  }
  ;(
    [
      'title',
      'subtitle',
      'authors',
      'publisher',
      'publishedDate',
      'pages',
      'language',
      'coverUrl',
      'description',
      'seriesHints',
      'bnfArk',
    ] as const
  ).forEach(fill)
  return updateBook(id, changes, db)
}

export type QuickAddResult =
  /** `elsewhere` : propriétaires (autres que celui de l'ajout) qui ont déjà ce livre. */
  | { status: 'added'; book: Book; elsewhere: string[] }
  | { status: 'duplicate'; book: Book }
  | { status: 'invalid' }

/**
 * Ajout instantané par ISBN : crée une fiche « en attente » sans attendre le réseau.
 * Les métadonnées sont complétées ensuite par enrich().
 */
export async function quickAddIsbn(
  raw: string,
  normalize: (s: string) => string | null,
  db: RoblivDB = defaultDb,
  ownerId: string = ME_ID,
): Promise<QuickAddResult> {
  const isbn13 = normalize(raw)
  if (!isbn13) return { status: 'invalid' }
  // Un même livre peut appartenir à deux personnes (offert à un enfant, par ex.).
  const existing = await findByIsbn(isbn13, db, ownerId)
  if (existing) return { status: 'duplicate', book: existing }
  const elsewhere = (await db.books.where('isbn13').equals(isbn13).toArray())
    .filter((b) => !b.deleted)
    .map((b) => b.ownerId ?? ME_ID)
  const book = await addBook(
    { isbn13, metaState: 'pending', ...(ownerId !== ME_ID && { ownerId }) },
    db,
  )
  return { status: 'added', book, elsewhere: [...new Set(elsewhere)] }
}
