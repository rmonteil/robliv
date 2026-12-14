import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { listBooks } from './books'
import { RoblivDB } from './db'
import { importLibib } from './libibImport'
import { listSeries } from './series'

const csv = `title,creators,ean_isbn13,status,added
"Blacksad - Tome 1 - Quelque part entre les ombres","Juan Díaz Canales, Juanjo Guarnido",9782205049848,Completed,2022-03-01
"Blacksad - Tome 2 - Arctic Nation","Juan Díaz Canales, Juanjo Guarnido",,In progress,
"Doublon","",9782205049848,,`

describe('import Libib', () => {
  it('ajoute les livres, ignore les doublons et range les séries', async () => {
    const db = new RoblivDB(`t-${Math.random()}`)
    const r = await importLibib(csv, db)
    expect(r).toEqual({ added: 2, duplicates: 1, toFetch: 1 })
    const books = await listBooks(db)
    expect(books.map((b) => b.status).sort()).toEqual(['read', 'reading'])
    const series = await listSeries(db)
    expect(series.map((s) => s.name)).toEqual(['Blacksad'])
    expect(books.map((b) => b.seriesNumber).sort()).toEqual([1, 2])
    expect(books.find((b) => b.seriesNumber === 1)?.addedAt).toBe(Date.parse('2022-03-01'))
  })
})
