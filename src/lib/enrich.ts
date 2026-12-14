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

const REPAIR_KEY = 'repair.meta.v1'

/**
 * Une fois : relance la recherche des livres sans couverture ou non trouvés, faits quand
 * Google Books échouait sur Android (clé refusée faute d'en-tête Referer).
 */
export async function repairMetadataOnce(): Promise<void> {
  if (await db.kv.get(REPAIR_KEY)) return
  const todo = (await db.books.toArray()).filter(
    (b) =>
      !b.deleted &&
      b.isbn13 &&
      (b.metaState === 'not-found' || (b.metaState === 'found' && !b.coverUrl)),
  )
  const worker = async () => {
    for (let b = todo.shift(); b; b = todo.shift()) await enrich(b, { force: true })
  }
  await Promise.all([worker(), worker(), worker()])
  await db.kv.put({ key: REPAIR_KEY, value: Date.now() })
}

addEventListener('online', () => void enrichPending())
