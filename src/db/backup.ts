import { mergeRecords } from '../core/mergeRecords'
import type { Book, Owner, Place, Series } from '../core/types'
import { db as defaultDb, type RoblivDB } from './db'

export interface BackupFile {
  format: 'robliv'
  version: 1
  exportedAt: string
  books: Book[]
  series: Series[]
  owners?: Owner[]
  places?: Place[]
}

/** Export complet, suppressions comprises, pour pouvoir restaurer fidèlement. */
export async function exportLibrary(db: RoblivDB = defaultDb): Promise<BackupFile> {
  return {
    format: 'robliv',
    version: 1,
    exportedAt: new Date().toISOString(),
    books: await db.books.toArray(),
    series: await db.series.toArray(),
    owners: await db.owners.toArray(),
    places: await db.places.toArray(),
  }
}

export interface ImportReport {
  books: number
  series: number
  keptLocal: number
}

export async function importLibrary(json: string, db: RoblivDB = defaultDb): Promise<ImportReport> {
  let data: BackupFile
  try {
    data = JSON.parse(json)
  } catch {
    throw new Error('Fichier illisible : ce n’est pas du JSON.')
  }
  if (data?.format !== 'robliv' || !Array.isArray(data.books)) {
    throw new Error('Ce fichier n’est pas une sauvegarde Robliv.')
  }
  const tables = [db.books, db.series, db.owners, db.places, db.outbox]
  return db.transaction('rw', tables, async () => {
    const books = mergeRecords(await db.books.toArray(), data.books)
    const series = mergeRecords(await db.series.toArray(), data.series ?? [])
    const owners = mergeRecords(await db.owners.toArray(), data.owners ?? [])
    const places = mergeRecords(await db.places.toArray(), data.places ?? [])
    await db.owners.bulkPut(owners.toApply)
    await db.places.bulkPut(places.toApply)
    await db.books.bulkPut(books.toApply)
    await db.series.bulkPut(series.toApply)
    const at = Date.now()
    await db.outbox.bulkPut([
      ...books.toApply.map((b) => ({
        key: `books:${b.id}`,
        table: 'books' as const,
        recordId: b.id,
        at,
      })),
      ...series.toApply.map((s) => ({
        key: `series:${s.id}`,
        table: 'series' as const,
        recordId: s.id,
        at,
      })),
      ...owners.toApply.map((o) => ({
        key: `owners:${o.id}`,
        table: 'owners' as const,
        recordId: o.id,
        at,
      })),
      ...places.toApply.map((p) => ({
        key: `places:${p.id}`,
        table: 'places' as const,
        recordId: p.id,
        at,
      })),
    ])
    return {
      books: books.toApply.length,
      series: series.toApply.length,
      keptLocal: books.keptLocal + series.keptLocal,
    }
  })
}
