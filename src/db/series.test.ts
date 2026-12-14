import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { addBook } from './books'
import { RoblivDB } from './db'
import {
  autoAssignSeries,
  confirmSeries,
  listSeries,
  mergeSeries,
  redetectAll,
  setBookSeries,
} from './series'

let db: RoblivDB
beforeEach(async () => {
  db = new RoblivDB(`t-${Math.random()}`)
  await db.open()
})

const asterix = (n: number, title: string) =>
  addBook(
    {
      title,
      seriesHints: [{ name: 'Astérix', number: n, source: 'bnf-461' }],
    },
    db,
  )

describe('séries en base', () => {
  it('regroupe automatiquement les tomes d’une même série', async () => {
    const a = await asterix(1, 'Astérix le Gaulois')
    const b = await asterix(12, 'Astérix aux jeux olympiques')
    const c = await addBook({ title: 'Astérix - Tome 3 - Astérix et les Goths' }, db)
    for (const x of [a, b, c]) await autoAssignSeries(x.id, db)

    const series = await listSeries(db)
    expect(series).toHaveLength(1)
    const books = await db.books.toArray()
    expect(books.map((x) => x.seriesNumber).sort((x, y) => x! - y!)).toEqual([1, 3, 12])
    expect(books.every((x) => x.seriesId === series[0].id)).toBe(true)
    expect(books.find((x) => x.id === b.id)?.seriesToConfirm).toBe(false)
  })

  it('marque « à confirmer » une détection peu sûre, puis la fige après confirmation', async () => {
    const b = await addBook({ title: 'Thorgal - 12 - La Cité du dieu perdu' }, db)
    const r = await autoAssignSeries(b.id, db)
    expect(r?.seriesToConfirm).toBe(true)
    await confirmSeries(b.id, db)
    const after = await db.books.get(b.id)
    expect(after?.seriesSource).toBe('manual')
    expect(after?.seriesToConfirm).toBe(false)
  })

  it('ne touche jamais un choix manuel', async () => {
    const b = await asterix(5, 'Le Tour de Gaule')
    await setBookSeries(b.id, 'Mes BD préférées', 2, db)
    await autoAssignSeries(b.id, db)
    await redetectAll(db)
    const series = await listSeries(db)
    expect(series.map((s) => s.name)).toEqual(['Mes BD préférées'])
    expect((await db.books.get(b.id))?.seriesNumber).toBe(2)
  })

  it('retirer un livre de sa série supprime la série devenue vide', async () => {
    const b = await asterix(5, 'Le Tour de Gaule')
    await autoAssignSeries(b.id, db)
    await setBookSeries(b.id, null, undefined, db)
    expect(await listSeries(db)).toHaveLength(0)
    expect((await db.books.get(b.id))?.seriesId).toBeUndefined()
  })

  it('fusionne deux séries', async () => {
    const a = await addBook({ title: 'A' }, db)
    const b = await addBook({ title: 'B' }, db)
    await setBookSeries(a.id, 'Les Tuniques bleues', 1, db)
    await setBookSeries(b.id, 'Blueberry', 2, db)
    const all = await listSeries(db)
    expect(all).toHaveLength(2)
    const s1 = all.find((s) => s.name === 'Les Tuniques bleues')!
    const s2 = all.find((s) => s.name === 'Blueberry')!
    await mergeSeries(s2.id, s1.id, db)
    expect(await listSeries(db)).toHaveLength(1)
    expect((await db.books.get(b.id))?.seriesId).toBe(s1.id)
  })
})
