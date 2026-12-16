import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { addBook, deleteBook, listBooks, updateBook } from '../db/books'
import { RoblivDB } from '../db/db'
import { setBookSeries } from '../db/series'
import { addOwner, listOwners } from '../db/owners'
import { addPlace, listPlaces } from '../db/places'
import type { DriveApi, RemoteFile } from './drive'
import { decodePayload, syncOnce } from './engine'

/** Faux Drive en mémoire, partagé entre « appareils ». */
function fakeDrive() {
  const files = new Map<string, { file: RemoteFile; name: string; data: Uint8Array }>()
  let n = 0
  const calls = { download: 0, write: 0 }
  const api: DriveApi & { onFind?: () => Promise<void> } = {
    async find(name) {
      await api.onFind?.()
      for (const f of files.values()) if (f.name === name) return { ...f.file }
      return null
    },
    async download(id) {
      calls.download++
      return files.get(id)!.data
    },
    async create(name, data) {
      calls.write++
      const file = { id: `f${++n}`, version: '1' }
      files.set(file.id, { file, name, data })
      return { ...file }
    },
    async update(id, data) {
      calls.write++
      const f = files.get(id)!
      f.file = { ...f.file, version: String(Number(f.file.version) + 1) }
      f.data = data
      return { ...f.file }
    },
  }
  return { api, files, calls }
}

const device = () => new RoblivDB(`t-${Math.random()}`)
const tick = () => new Promise((r) => setTimeout(r, 3))

describe('synchronisation Drive', () => {
  it('envoie la bibliothèque au premier cycle et vide l’outbox', async () => {
    const { api, files } = fakeDrive()
    const a = device()
    await addBook({ title: 'Dune' }, a)
    const r = await syncOnce(a, api)
    expect(r.pushed).toBe(true)
    expect(await a.outbox.count()).toBe(0)
    const stored = await decodePayload([...files.values()][0].data)
    expect(stored.books.map((b) => b.title)).toEqual(['Dune'])
  })

  it('ne fait rien quand rien n’a changé', async () => {
    const { api, calls } = fakeDrive()
    const a = device()
    await addBook({ title: 'Dune' }, a)
    await syncOnce(a, api)
    const before = { ...calls }
    const r = await syncOnce(a, api)
    expect(r).toMatchObject({ pulled: 0, pushed: false })
    expect(calls).toEqual(before)
  })

  it('fait converger deux appareils, suppressions comprises', async () => {
    const { api } = fakeDrive()
    const phone = device()
    const laptop = device()
    const dune = await addBook({ title: 'Dune' }, phone)
    await syncOnce(phone, api)
    await syncOnce(laptop, api)
    expect((await listBooks(laptop)).map((b) => b.title)).toEqual(['Dune'])

    // Modifications des deux côtés, hors ligne.
    await tick()
    await updateBook(dune.id, { status: 'read' }, laptop)
    await addBook({ title: 'Fondation' }, phone)
    const ubik = await addBook({ title: 'Ubik' }, laptop)
    await syncOnce(laptop, api)
    await syncOnce(phone, api)
    await tick()
    await deleteBook(ubik.id, phone)
    await syncOnce(phone, api)
    await syncOnce(laptop, api)

    for (const d of [phone, laptop]) {
      const books = await listBooks(d)
      expect(books.map((b) => b.title).sort()).toEqual(['Dune', 'Fondation'])
      expect(books.find((b) => b.title === 'Dune')?.status).toBe('read')
    }
  })

  it('le dernier modifié gagne sur un même livre', async () => {
    const { api } = fakeDrive()
    const a = device()
    const b = device()
    const book = await addBook({ title: 'Titre' }, a)
    await syncOnce(a, api)
    await syncOnce(b, api)
    await updateBook(book.id, { notes: 'note A' }, a)
    await tick()
    await updateBook(book.id, { notes: 'note B, plus récente' }, b)
    await syncOnce(a, api)
    await syncOnce(b, api)
    await syncOnce(a, api)
    for (const d of [a, b]) expect((await listBooks(d))[0].notes).toBe('note B, plus récente')
  })

  it('synchronise aussi les séries', async () => {
    const { api } = fakeDrive()
    const a = device()
    const b = device()
    const book = await addBook({ title: 'Blacksad 1' }, a)
    await setBookSeries(book.id, 'Blacksad', 1, a)
    await syncOnce(a, api)
    await syncOnce(b, api)
    const [s] = await b.series.toArray()
    expect(s.name).toBe('Blacksad')
    expect((await listBooks(b))[0].seriesId).toBe(s.id)
  })

  it('recommence si un autre appareil écrit pendant la fusion', async () => {
    const shared = fakeDrive()
    const a = device()
    const b = device()
    await addBook({ title: 'A1' }, a)
    await syncOnce(a, shared.api)
    await addBook({ title: 'B1' }, b)
    // Pendant la sync de B, A écrit une fois sur Drive.
    let raced = false
    shared.api.onFind = async () => {
      if (raced) return
      raced = true
      shared.api.onFind = undefined
      await addBook({ title: 'A2' }, a)
      await syncOnce(a, shared.api)
    }
    await syncOnce(b, shared.api)
    await syncOnce(a, shared.api)
    for (const d of [a, b]) {
      expect((await listBooks(d)).map((x) => x.title).sort()).toEqual(['A1', 'A2', 'B1'])
    }
  })

  it('ne perd pas une modification faite pendant la sync', async () => {
    const { api } = fakeDrive()
    const a = device()
    await addBook({ title: 'Avant' }, a)
    api.onFind = async () => {
      api.onFind = undefined
      await tick()
      await addBook({ title: 'Pendant' }, a)
    }
    await syncOnce(a, api)
    expect(await a.outbox.count()).toBe(1)
    await syncOnce(a, api)
    expect(await a.outbox.count()).toBe(0)
  })

  it('synchronise les propriétaires et le propriétaire des livres', async () => {
    const { api } = fakeDrive()
    const a = device()
    const b = device()
    const lea = await addOwner('Léa', a)
    await addBook({ title: 'Tchoupi', ownerId: lea.id }, a)
    await syncOnce(a, api)
    await syncOnce(b, api)
    expect((await listOwners(b)).map((o) => o.name)).toEqual(['Moi', 'Léa'])
    expect((await listBooks(b))[0].ownerId).toBe(lea.id)
  })

  it('propage un lieu créé dans les réglages', async () => {
    const { api } = fakeDrive()
    const a = device()
    const b = device()
    await addPlace('Maison de campagne', a)
    await syncOnce(a, api)
    await syncOnce(b, api)
    expect((await listPlaces(b)).map((p) => p.name)).toEqual(['Maison de campagne'])
  })
})
