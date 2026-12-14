import { ulid } from 'ulid'
import { ME_DEFAULT_NAME, ME_ID, type Owner } from '../core/types'
import { db as defaultDb, type RoblivDB } from './db'

async function touchOwner(db: RoblivDB, id: string, at: number) {
  await db.outbox.put({ key: `owners:${id}`, table: 'owners', recordId: id, at })
}

/** Propriétaires visibles, « moi » en premier (créé virtuellement s'il n'a jamais été renommé). */
export function ownersFrom(records: Owner[]): Owner[] {
  const alive = records.filter((o) => !o.deleted)
  const me = alive.find((o) => o.id === ME_ID) ?? {
    id: ME_ID,
    name: ME_DEFAULT_NAME,
    updatedAt: 0,
    deleted: false,
  }
  const others = alive
    .filter((o) => o.id !== ME_ID)
    .sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }))
  return [me, ...others]
}

export async function listOwners(db: RoblivDB = defaultDb): Promise<Owner[]> {
  return ownersFrom(await db.owners.toArray())
}

export async function addOwner(name: string, db: RoblivDB = defaultDb): Promise<Owner> {
  const at = Date.now()
  const owner: Owner = { id: ulid(), name: name.trim(), updatedAt: at, deleted: false }
  await db.transaction('rw', db.owners, db.outbox, async () => {
    await db.owners.add(owner)
    await touchOwner(db, owner.id, at)
  })
  return owner
}

export async function renameOwner(id: string, name: string, db: RoblivDB = defaultDb) {
  const at = Date.now()
  await db.transaction('rw', db.owners, db.outbox, async () => {
    const current = await db.owners.get(id)
    await db.owners.put({ id, deleted: false, ...current, name: name.trim(), updatedAt: at })
    await touchOwner(db, id, at)
  })
}

/** Supprime un propriétaire ; ses livres reviennent à « moi ». Renvoie le nombre de livres repris. */
export async function deleteOwner(id: string, db: RoblivDB = defaultDb): Promise<number> {
  if (id === ME_ID) throw new Error('Le propriétaire principal ne peut pas être supprimé')
  const at = Date.now()
  return db.transaction('rw', db.owners, db.books, db.outbox, async () => {
    const books = (await db.books.toArray()).filter((b) => b.ownerId === id)
    for (const b of books) {
      await db.books.put({ ...b, ownerId: undefined, updatedAt: at })
      await db.outbox.put({ key: `books:${b.id}`, table: 'books', recordId: b.id, at })
    }
    const current = await db.owners.get(id)
    if (current) {
      await db.owners.put({ ...current, deleted: true, updatedAt: at })
      await touchOwner(db, id, at)
    }
    return books.length
  })
}
