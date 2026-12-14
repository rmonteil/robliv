import type { Book } from '../core/types'
import { db } from '../db/db'
import { applyMetadata } from '../db/books'
import { autoAssignSeries } from '../db/series'
import { lookupIsbn } from '../sources'

const inflight = new Set<string>()

/** Cherche les métadonnées d'un livre ; hors ligne, il reste « en attente ». */
export async function enrich(book: Book, opts: { force?: boolean } = {}): Promise<void> {
  if (!book.isbn13 || inflight.has(book.id)) return
  inflight.add(book.id)
  try {
    const r = await lookupIsbn(book.isbn13, { useCache: !opts.force })
    await applyMetadata(book.id, r.metadata, r.sources)
    await autoAssignSeries(book.id)
  } catch (e) {
    console.warn('[robliv] métadonnées indisponibles pour', book.isbn13, e)
  } finally {
    inflight.delete(book.id)
  }
}

/** Reprend les livres en attente, trois à la fois. */
export async function enrichPending(): Promise<void> {
  const pending = (await db.books.toArray()).filter((b) => !b.deleted && b.metaState === 'pending')
  const queue = [...pending]
  const worker = async () => {
    for (let b = queue.shift(); b; b = queue.shift()) await enrich(b)
  }
  await Promise.all([worker(), worker(), worker()])
}

addEventListener('online', () => void enrichPending())
