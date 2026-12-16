import { mergeRecords } from '../core/mergeRecords'
import type { Book, Owner, Place, Series } from '../core/types'
import type { RoblivDB } from '../db/db'
import type { DriveApi } from './drive'

export const SYNC_FILE = 'library.json.gz'
const TOMBSTONE_TTL = 90 * 24 * 3600 * 1000
const MAX_ATTEMPTS = 3

export interface SyncPayload {
  format: 'robliv-sync'
  version: 1
  writtenAt: number
  books: Book[]
  series: Series[]
  /** Absent des fichiers écrits avant l'ajout des propriétaires. */
  owners?: Owner[]
  /** Absent des fichiers écrits avant l'ajout des lieux. */
  places?: Place[]
}

export interface SyncResult {
  pulled: number
  pushed: boolean
  remoteVersion: string
}

async function gzip(text: string): Promise<Uint8Array> {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

async function gunzip(data: Uint8Array): Promise<string> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Response(stream).text()
}

export async function encodePayload(p: SyncPayload): Promise<Uint8Array> {
  return gzip(JSON.stringify(p))
}

export async function decodePayload(data: Uint8Array): Promise<SyncPayload> {
  const p = JSON.parse(await gunzip(data)) as SyncPayload
  if (p.format !== 'robliv-sync' || !Array.isArray(p.books)) {
    throw new Error('Fichier de synchronisation illisible')
  }
  return p
}

/** Les suppressions sont gardées 90 jours pour atteindre tous les appareils, puis oubliées. */
function prune<T extends { deleted: boolean; updatedAt: number }>(records: T[], now: number): T[] {
  return records.filter((r) => !r.deleted || now - r.updatedAt < TOMBSTONE_TTL)
}

const KV_VERSION = 'sync.remoteVersion'

/**
 * Un cycle de synchronisation :
 * 1. lire la version du fichier distant ; s'il a changé, le télécharger et fusionner
 *    (dernier updatedAt gagne, enregistrement par enregistrement) ;
 * 2. s'il y a des modifications locales (outbox) ou si le distant est en retard, réécrire
 *    le fichier fusionné, après avoir vérifié que personne ne l'a modifié entre-temps ;
 * 3. vider l'outbox des modifications envoyées.
 */
export async function syncOnce(db: RoblivDB, drive: DriveApi): Promise<SyncResult> {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const startedAt = Date.now()
    const known = (await db.kv.get(KV_VERSION))?.value as string | undefined
    const remote = await drive.find(SYNC_FILE)
    let pulled = 0
    let remoteBehind = !remote

    if (remote && remote.version !== known) {
      const payload = await decodePayload(await drive.download(remote.id))
      const books = mergeRecords(await db.books.toArray(), payload.books)
      const series = mergeRecords(await db.series.toArray(), payload.series ?? [])
      const owners = mergeRecords(await db.owners.toArray(), payload.owners ?? [])
      const places = mergeRecords(await db.places.toArray(), payload.places ?? [])
      await db.transaction('rw', db.books, db.series, db.owners, db.places, async () => {
        await db.owners.bulkPut(owners.toApply)
        await db.places.bulkPut(places.toApply)
        await db.books.bulkPut(books.toApply)
        await db.series.bulkPut(series.toApply)
      })
      pulled =
        books.toApply.length + series.toApply.length + owners.toApply.length + places.toApply.length
      // Des enregistrements locaux absents ou plus récents que le distant : à renvoyer.
      const remoteIds = new Map(
        [
          ...payload.books,
          ...(payload.series ?? []),
          ...(payload.owners ?? []),
          ...(payload.places ?? []),
        ].map((r) => [r.id, r.updatedAt]),
      )
      const local = [
        ...(await db.books.toArray()),
        ...(await db.series.toArray()),
        ...(await db.owners.toArray()),
        ...(await db.places.toArray()),
      ]
      remoteBehind = local.some((r) => (remoteIds.get(r.id) ?? -1) < r.updatedAt)
    }

    const pending = await db.outbox.where('at').belowOrEqual(startedAt).toArray()
    if (!pending.length && !remoteBehind) {
      if (remote) await db.kv.put({ key: KV_VERSION, value: remote.version })
      return { pulled, pushed: false, remoteVersion: remote?.version ?? '' }
    }

    // Quelqu'un a écrit pendant la fusion ? On recommence avec sa version.
    if (remote) {
      const again = await drive.find(SYNC_FILE)
      if (again && again.version !== remote.version) continue
    }

    const now = Date.now()
    const books = prune(await db.books.toArray(), now)
    const series = prune(await db.series.toArray(), now)
    const owners = prune(await db.owners.toArray(), now)
    const places = prune(await db.places.toArray(), now)
    const data = await encodePayload({
      format: 'robliv-sync',
      version: 1,
      writtenAt: now,
      books,
      series,
      owners,
      places,
    })
    const written = remote
      ? await drive.update(remote.id, data)
      : await drive.create(SYNC_FILE, data)

    const tables = [db.books, db.series, db.owners, db.places, db.outbox, db.kv]
    await db.transaction('rw', tables, async () => {
      await db.outbox.bulkDelete(pending.map((p) => p.key))
      await db.kv.put({ key: KV_VERSION, value: written.version })
      // Purge locale des suppressions anciennes, déjà propagées.
      const keepB = new Set(books.map((b) => b.id))
      const keepS = new Set(series.map((s) => s.id))
      await db.books.bulkDelete(
        (await db.books.toArray()).filter((b) => !keepB.has(b.id)).map((b) => b.id),
      )
      await db.series.bulkDelete(
        (await db.series.toArray()).filter((s) => !keepS.has(s.id)).map((s) => s.id),
      )
      const keepO = new Set(owners.map((o) => o.id))
      await db.owners.bulkDelete(
        (await db.owners.toArray()).filter((o) => !keepO.has(o.id)).map((o) => o.id),
      )
      const keepP = new Set(places.map((p) => p.id))
      await db.places.bulkDelete(
        (await db.places.toArray()).filter((p) => !keepP.has(p.id)).map((p) => p.id),
      )
    })
    return { pulled, pushed: true, remoteVersion: written.version }
  }
  throw new Error('Le fichier Drive change sans arrêt : nouvel essai plus tard')
}

/** Oublie l'état de sync (déconnexion) : le prochain cycle refusionnera tout. */
export async function resetSyncState(db: RoblivDB): Promise<void> {
  await db.kv.delete(KV_VERSION)
}
