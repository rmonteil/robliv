import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { RoblivDB } from './db'
import { addPlace, deletePlace, listPlaces } from './places'

const fresh = () => new RoblivDB(`t-${Math.random()}`)

describe('lieux créés dans les réglages', () => {
  it('ajoute, dédoublonne sans tenir compte de la casse et supprime', async () => {
    const db = fresh()
    await addPlace(' Grenier ', db)
    await addPlace('grenier', db)
    expect((await listPlaces(db)).map((p) => p.name)).toEqual(['grenier'])
    expect((await db.outbox.toArray()).map((e) => e.key)).toEqual(['places:grenier'])
    expect(await deletePlace('GRENIER', db)).toBe(true)
    expect(await deletePlace('Cave', db)).toBe(false)
    expect(await listPlaces(db)).toEqual([])
    // La suppression reste enregistrée pour atteindre les autres appareils.
    expect((await db.places.get('grenier'))?.deleted).toBe(true)
  })
})
