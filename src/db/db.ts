import Dexie, { type EntityTable } from 'dexie'
import type { Book, MetaCacheEntry, OutboxEntry, Series } from '../core/types'

export class RoblivDB extends Dexie {
  books!: EntityTable<Book, 'id'>
  series!: EntityTable<Series, 'id'>
  outbox!: EntityTable<OutboxEntry, 'key'>
  metaCache!: EntityTable<MetaCacheEntry, 'isbn13'>

  constructor(name = 'robliv') {
    super(name)
    this.version(1).stores({
      books: 'id, isbn13, seriesId, updatedAt, addedAt, deleted',
      series: 'id, normalizedName, updatedAt, deleted',
      outbox: 'key, at',
      metaCache: 'isbn13, fetchedAt',
    })
  }
}

export const db = new RoblivDB()
