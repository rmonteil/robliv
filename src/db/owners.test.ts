import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { normalizeIsbn } from '../core/isbn'
import { ME_ID } from '../core/types'
import { addBook, quickAddIsbn } from './books'
import { RoblivDB } from './db'
import { addOwner, deleteOwner, listOwners, renameOwner } from './owners'

const fresh = () => new RoblivDB(`t-${Math.random()}`)

describe('propriétaires', () => {
  it('« Moi » existe toujours, en premier, et peut être renommé', async () => {
    const db = fresh()
    expect((await listOwners(db)).map((o) => o.name)).toEqual(['Moi'])
    await addOwner('Zoé', db)
    await addOwner('Léa', db)
    await renameOwner(ME_ID, 'Robin', db)
    expect((await listOwners(db)).map((o) => o.name)).toEqual(['Robin', 'Léa', 'Zoé'])
    expect((await db.outbox.toArray()).some((e) => e.table === 'owners')).toBe(true)
  })

  it('un même ISBN peut appartenir à deux propriétaires', async () => {
    const db = fresh()
    const lea = await addOwner('Léa', db)
    const mine = await quickAddIsbn('9782070368228', normalizeIsbn, db)
    expect(mine.status).toBe('added')
    const hers = await quickAddIsbn('9782070368228', normalizeIsbn, db, lea.id)
    expect(hers.status).toBe('added')
    expect(hers.status === 'added' && hers.book.ownerId).toBe(lea.id)
    expect(hers.status === 'added' && hers.elsewhere).toEqual([ME_ID])
    const again = await quickAddIsbn('9782070368228', normalizeIsbn, db, lea.id)
    expect(again.status).toBe('duplicate')
  })

  it('supprimer un propriétaire rend ses livres à « moi »', async () => {
    const db = fresh()
    const lea = await addOwner('Léa', db)
    const b = await addBook({ title: 'Tchoupi', ownerId: lea.id }, db)
    expect(await deleteOwner(lea.id, db)).toBe(1)
    expect((await db.books.get(b.id))?.ownerId).toBeUndefined()
    expect((await listOwners(db)).map((o) => o.id)).toEqual([ME_ID])
    await expect(deleteOwner(ME_ID, db)).rejects.toThrow()
  })
})
