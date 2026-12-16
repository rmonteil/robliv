import Dexie, { type EntityTable } from 'dexie'
import type { Book, MetaCacheEntry, OutboxEntry, Owner, Place, Series } from '../core/types'

/** Petites valeurs persistantes (état de la sync…). */
export interface KeyValue {
  key: string
  value: unknown
}

export class RoblivDB extends Dexie {
  books!: EntityTable<Book, 'id'>
  series!: EntityTable<Series, 'id'>
  outbox!: EntityTable<OutboxEntry, 'key'>
  metaCache!: EntityTable<MetaCacheEntry, 'isbn13'>
  kv!: EntityTable<KeyValue, 'key'>
  owners!: EntityTable<Owner, 'id'>
  places!: EntityTable<Place, 'id'>

  constructor(name = 'robliv') {
    super(name)
    this.version(1).stores({
      books: 'id, isbn13, seriesId, updatedAt, addedAt, deleted',
      series: 'id, normalizedName, updatedAt, deleted',
      outbox: 'key, at',
      metaCache: 'isbn13, fetchedAt',
    })
    this.version(2).stores({ kv: 'key' })
    this.version(3).stores({ owners: 'id, updatedAt, deleted' })
    this.version(4).stores({ places: 'id, updatedAt, deleted' })
  }
}

export const db = new RoblivDB()
