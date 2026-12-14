import { liveQuery } from 'dexie'
import type { Book, Series } from '../core/types'
import { db } from '../db/db'

/** Bibliothèque réactive : se met à jour à chaque écriture dans IndexedDB. */
export const library = $state({
  books: [] as Book[],
  series: [] as Series[],
  ready: false,
})

liveQuery(() => db.books.toArray()).subscribe({
  next: (all) => {
    library.books = all.filter((b) => !b.deleted)
    library.ready = true
  },
  error: (e) => console.error('[robliv] lecture de la base', e),
})

liveQuery(() => db.series.toArray()).subscribe({
  next: (all) => {
    library.series = all.filter((s) => !s.deleted)
  },
  error: (e) => console.error('[robliv] lecture des séries', e),
})

export function seriesOf(book: Book): Series | undefined {
  return book.seriesId ? library.series.find((s) => s.id === book.seriesId) : undefined
}
