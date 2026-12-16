import { placeKey } from '../core/locations'
import type { Place } from '../core/types'
import { db as defaultDb, type RoblivDB } from './db'

/** Lieux créés depuis les réglages (voir Place). */
export async function listPlaces(db: RoblivDB = defaultDb): Promise<Place[]> {
  return (await db.places.toArray()).filter((p) => !p.deleted)
}

async function write(db: RoblivDB, place: Place) {
  await db.transaction('rw', db.places, db.outbox, async () => {
    await db.places.put(place)
    await db.outbox.put({
      key: `places:${place.id}`,
      table: 'places',
      recordId: place.id,
      at: place.updatedAt,
    })
  })
}

/** Crée (ou fait revivre) un lieu sans livre. */
export async function addPlace(name: string, db: RoblivDB = defaultDb): Promise<Place> {
  const place: Place = {
    id: placeKey(name),
    name: name.trim(),
    updatedAt: Date.now(),
    deleted: false,
  }
  await write(db, place)
  return place
}

/** Oublie un lieu créé dans les réglages. Renvoie vrai s'il existait. */
export async function deletePlace(name: string, db: RoblivDB = defaultDb): Promise<boolean> {
  const current = await db.places.get(placeKey(name))
  if (!current || current.deleted) return false
  await write(db, { ...current, deleted: true, updatedAt: Date.now() })
  return true
}
