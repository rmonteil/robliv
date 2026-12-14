import { parseLibibCsv } from '../core/libib'
import { addBook, findByIsbn } from './books'
import { db as defaultDb, type RoblivDB } from './db'
import { autoAssignSeries } from './series'

export interface LibibReport {
  added: number
  duplicates: number
  toFetch: number
}

/** Importe un export CSV Libib ; les ISBN déjà présents sont ignorés. */
export async function importLibib(text: string, db: RoblivDB = defaultDb): Promise<LibibReport> {
  const rows = parseLibibCsv(text)
  const report: LibibReport = { added: 0, duplicates: 0, toFetch: 0 }
  for (const row of rows) {
    if (row.isbn13 && (await findByIsbn(row.isbn13, db))) {
      report.duplicates++
      continue
    }
    const book = await addBook(row, db)
    report.added++
    if (book.metaState === 'pending') report.toFetch++
    // Rangement immédiat d'après le titre ; affiné quand les infos en ligne arrivent.
    await autoAssignSeries(book.id, db)
  }
  return report
}
