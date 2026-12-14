import { liveQuery } from 'dexie'
import type { Book } from '../core/types'
import { db } from '../db/db'

/** Bibliothèque réactive : se met à jour à chaque écriture dans IndexedDB. */
export const library = $state({ books: [] as Book[], ready: false })

liveQuery(() => db.books.toArray()).subscribe({
  next: (all) => {
    library.books = all.filter((b) => !b.deleted)
    library.ready = true
  },
  error: (e) => console.error('[robliv] lecture de la base', e),
})
