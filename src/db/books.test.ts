import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { RoblivDB } from './db'
import { addBook, applyMetadata, deleteBook, findByIsbn, listBooks, updateBook } from './books'

let db: RoblivDB

beforeEach(async () => {
  db = new RoblivDB(`test-${Math.random()}`)
  await db.open()
})

describe('books', () => {
  it('ajoute un livre et le note dans l’outbox', async () => {
    const b = await addBook({ title: 'Dune', authors: ['Frank Herbert'] }, db)
    expect(b.id).toMatch(/^[0-9A-Z]{26}$/)
    expect(await listBooks(db)).toHaveLength(1)
    expect(await db.outbox.get(`books:${b.id}`)).toBeTruthy()
  })

  it('met à jour updatedAt et garde addedAt', async () => {
    const b = await addBook({ title: 'A' }, db)
    await new Promise((r) => setTimeout(r, 5))
    const u = await updateBook(b.id, { title: 'B' }, db)
    expect(u?.title).toBe('B')
    expect(u!.updatedAt).toBeGreaterThan(b.updatedAt)
    expect(u?.addedAt).toBe(b.addedAt)
  })

  it('date le passage à « Lu » (bilan mensuel)', async () => {
    const b = await addBook({ title: 'A' }, db)
    const r = await updateBook(b.id, { status: 'read' }, db)
    expect(r?.readAt).toBe(r?.updatedAt)
    const back = await updateBook(b.id, { status: 'reading' }, db)
    expect(back?.readAt).toBeUndefined()
  })

  it('supprime en douceur', async () => {
    const b = await addBook({ title: 'A', isbn13: '9782070368228' }, db)
    await deleteBook(b.id, db)
    expect(await listBooks(db)).toHaveLength(0)
    expect(await findByIsbn('9782070368228', db)).toBeUndefined()
    expect((await db.books.get(b.id))?.deleted).toBe(true)
  })

  it('applyMetadata ne remplit que les champs vides', async () => {
    const b = await addBook(
      { isbn13: '9782070368228', title: 'Mon titre', metaState: 'pending' },
      db,
    )
    const u = await applyMetadata(
      b.id,
      { title: 'Titre en ligne', authors: ['X'], pages: 120 },
      ['bnf'],
      db,
    )
    expect(u?.title).toBe('Mon titre')
    expect(u?.authors).toEqual(['X'])
    expect(u?.pages).toBe(120)
    expect(u?.metaState).toBe('found')
  })

  it('applyMetadata marque introuvable', async () => {
    const b = await addBook({ isbn13: '9782070368228', metaState: 'pending' }, db)
    const u = await applyMetadata(b.id, null, [], db)
    expect(u?.metaState).toBe('not-found')
  })
})

describe('quickAddIsbn', () => {
  it('ajoute, détecte les doublons et refuse les codes invalides', async () => {
    const { quickAddIsbn } = await import('./books')
    const { normalizeIsbn } = await import('../core/isbn')
    const first = await quickAddIsbn('978-2-07-036822-8', normalizeIsbn, db)
    expect(first.status).toBe('added')
    if (first.status === 'added') expect(first.book.metaState).toBe('pending')
    expect((await quickAddIsbn('9782070368228', normalizeIsbn, db)).status).toBe('duplicate')
    expect((await quickAddIsbn('1234', normalizeIsbn, db)).status).toBe('invalid')
    expect(await listBooks(db)).toHaveLength(1)
  })
})

describe('actions groupées', () => {
  it('modifie plusieurs livres puis annule', async () => {
    const { updateBooks, restoreBooks } = await import('./books')
    const db = new RoblivDB(`t-${Math.random()}`)
    const a = await addBook({ title: 'A' }, db)
    const b = await addBook({ title: 'B', status: 'reading' }, db)
    const before = await updateBooks([a.id, b.id], { status: 'read' }, db)
    expect((await db.books.toArray()).map((x) => x.status)).toEqual(['read', 'read'])
    expect((await db.books.toArray()).every((x) => x.readAt)).toBe(true)
    await restoreBooks(before, db)
    const after = await db.books.toArray()
    expect(after.map((x) => x.status).sort()).toEqual(['reading', 'to-read'])
    expect(after.every((x) => x.updatedAt >= before[0].updatedAt)).toBe(true)
  })

  it('renomme plusieurs livres puis annule', async () => {
    const { renameBooks, restoreBooks } = await import('./books')
    const db = new RoblivDB(`t-${Math.random()}`)
    const a = await addBook({ title: 'A' }, db)
    const b = await addBook({ title: 'B' }, db)
    const before = await renameBooks(
      [
        { id: a.id, title: 'Série 1 - A' },
        { id: b.id, title: 'B' },
      ],
      db,
    )
    expect(before.map((x) => x.id)).toEqual([a.id])
    expect((await db.books.get(a.id))?.title).toBe('Série 1 - A')
    expect(await db.outbox.get(`books:${a.id}`)).toBeTruthy()
    await restoreBooks(before, db)
    expect((await db.books.get(a.id))?.title).toBe('A')
  })
})
