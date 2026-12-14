import { ulid } from 'ulid'
import { guessSeries, matchSeries, normalizeSeriesName } from '../core/series'
import type { Book, Series } from '../core/types'
import { updateBook } from './books'
import { db as defaultDb, type RoblivDB } from './db'

async function touchSeries(db: RoblivDB, id: string, at: number) {
  await db.outbox.put({ key: `series:${id}`, table: 'series', recordId: id, at })
}

export async function listSeries(db: RoblivDB = defaultDb): Promise<Series[]> {
  return (await db.series.toArray()).filter((s) => !s.deleted)
}

export async function updateSeries(
  id: string,
  changes: Partial<Omit<Series, 'id'>>,
  db: RoblivDB = defaultDb,
): Promise<void> {
  const at = Date.now()
  await db.transaction('rw', db.series, db.outbox, async () => {
    const current = await db.series.get(id)
    if (!current) return
    const next = { ...current, ...changes, id, updatedAt: at }
    if (changes.name) next.normalizedName = normalizeSeriesName(changes.name)
    await db.series.put(next)
    await touchSeries(db, id, at)
  })
}

/**
 * Trouve une série existante qui correspond au nom, sinon la crée.
 * `fuzzy` : accepte un rapprochement approximatif (détection automatique).
 */
export async function findOrCreateSeries(
  name: string,
  db: RoblivDB = defaultDb,
  fuzzy = false,
): Promise<{ series: Series; exact: boolean }> {
  const existing = matchSeries(name, await listSeries(db), fuzzy)
  if (existing) return existing
  const at = Date.now()
  const series: Series = {
    id: ulid(),
    name: name.trim(),
    normalizedName: normalizeSeriesName(name),
    updatedAt: at,
    deleted: false,
  }
  await db.series.add(series)
  await touchSeries(db, series.id, at)
  return { series, exact: true }
}

/** Supprime (en douceur) les séries qui n'ont plus aucun livre. */
export async function cleanupEmptySeries(db: RoblivDB = defaultDb): Promise<void> {
  const used = new Set(
    (await db.books.toArray()).filter((b) => !b.deleted && b.seriesId).map((b) => b.seriesId),
  )
  for (const s of await listSeries(db)) {
    if (!used.has(s.id)) await updateSeries(s.id, { deleted: true }, db)
  }
}

/**
 * Rattache automatiquement un livre à une série. Ne touche jamais un livre
 * dont la série a été choisie ou confirmée à la main.
 */
export async function autoAssignSeries(
  bookId: string,
  db: RoblivDB = defaultDb,
): Promise<Book | undefined> {
  const book = await db.books.get(bookId)
  if (!book || book.deleted || book.seriesSource === 'manual') return book
  const guess = guessSeries(book)
  if (!guess) return book
  const { series, exact } = await findOrCreateSeries(guess.name, db, true)
  const updated = await updateBook(
    bookId,
    {
      seriesId: series.id,
      seriesNumber: guess.number ?? book.seriesNumber,
      seriesSource: 'auto',
      seriesToConfirm: guess.confidence === 'low' || !exact,
    },
    db,
  )
  if (book.seriesId && book.seriesId !== series.id) await cleanupEmptySeries(db)
  return updated
}

/** Choix manuel : nom de série (ou null pour retirer) et numéro. */
export async function setBookSeries(
  bookId: string,
  name: string | null,
  number: number | undefined,
  db: RoblivDB = defaultDb,
): Promise<void> {
  const series = name?.trim() ? (await findOrCreateSeries(name, db)).series : undefined
  await updateBook(
    bookId,
    {
      seriesId: series?.id,
      seriesNumber: series ? number : undefined,
      seriesSource: 'manual',
      seriesToConfirm: false,
    },
    db,
  )
  await cleanupEmptySeries(db)
}

export async function confirmSeries(bookId: string, db: RoblivDB = defaultDb): Promise<void> {
  await updateBook(bookId, { seriesSource: 'manual', seriesToConfirm: false }, db)
}

/** Fusionne deux séries : les livres de `fromId` rejoignent `intoId`. */
export async function mergeSeries(
  fromId: string,
  intoId: string,
  db: RoblivDB = defaultDb,
): Promise<void> {
  if (fromId === intoId) return
  const books = (await db.books.where('seriesId').equals(fromId).toArray()).filter(
    (b) => !b.deleted,
  )
  for (const b of books) {
    await updateBook(b.id, { seriesId: intoId, seriesSource: 'manual', seriesToConfirm: false }, db)
  }
  await updateSeries(fromId, { deleted: true }, db)
}

/** Relance la détection sur toute la bibliothèque (hors choix manuels). */
export async function redetectAll(db: RoblivDB = defaultDb): Promise<number> {
  const books = (await db.books.toArray()).filter((b) => !b.deleted && b.seriesSource !== 'manual')
  let assigned = 0
  for (const b of books) {
    const r = await autoAssignSeries(b.id, db)
    if (r?.seriesId) assigned++
  }
  await cleanupEmptySeries(db)
  return assigned
}
