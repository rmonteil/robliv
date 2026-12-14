import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { addBook, listBooks, updateBook } from './books'
import { exportLibrary, importLibrary } from './backup'
import { RoblivDB } from './db'

const fresh = () => new RoblivDB(`t-${Math.random()}`)

describe('export / import', () => {
  it('restaure une bibliothèque dans une base vide', async () => {
    const a = fresh()
    await addBook({ title: 'Dune' }, a)
    await addBook({ title: 'Fondation' }, a)
    const file = JSON.stringify(await exportLibrary(a))

    const b = fresh()
    const report = await importLibrary(file, b)
    expect(report.books).toBe(2)
    expect((await listBooks(b)).map((x) => x.title).sort()).toEqual(['Dune', 'Fondation'])
  })

  it('ne remplace pas une version locale plus récente', async () => {
    const a = fresh()
    const book = await addBook({ title: 'Ancien' }, a)
    const file = JSON.stringify(await exportLibrary(a))
    await new Promise((r) => setTimeout(r, 5))
    await updateBook(book.id, { title: 'Nouveau' }, a)
    const report = await importLibrary(file, a)
    expect(report.keptLocal).toBe(1)
    expect((await listBooks(a))[0].title).toBe('Nouveau')
  })

  it('refuse un fichier étranger', async () => {
    await expect(importLibrary('{"foo":1}', fresh())).rejects.toThrow(/sauvegarde Robliv/)
    await expect(importLibrary('pas du json', fresh())).rejects.toThrow(/illisible/)
  })
})
