import { describe, expect, it } from 'vitest'
import { parseCsv } from './csv'
import { LIBIB_COLUMNS, toLibibCsv, toSpreadsheetCsv } from './exportFormats'
import { parseLibibCsv } from './libib'
import type { Book, Owner, Series } from './types'

const series: Series[] = [
  { id: 's1', name: 'Jour J', normalizedName: 'jour j', updatedAt: 0, deleted: false },
]
const owners: Owner[] = [{ id: 'o1', name: 'Léa', updatedAt: 0, deleted: false }]
const books: Book[] = [
  {
    id: 'b1',
    isbn13: '9782756035369',
    title: 'Colomb Pacha',
    authors: ['Fred Duval', 'Jean-Pierre Pécau'],
    publisher: 'Delcourt',
    publishedDate: '2013',
    pages: 56,
    seriesId: 's1',
    seriesNumber: 13,
    status: 'read',
    rating: 4,
    location: 'Chez les parents',
    loan: { to: 'Paul', since: new Date(2026, 11, 10).getTime() },
    notes: 'Prêté, "rendu"',
    metaState: 'found',
    addedAt: Date.UTC(2026, 11, 6),
    updatedAt: 0,
    deleted: false,
  },
  {
    id: 'b2',
    title: 'Tchoupi',
    authors: [],
    ownerId: 'o1',
    status: 'to-read',
    metaState: 'manual',
    addedAt: Date.UTC(2026, 11, 7),
    updatedAt: 0,
    deleted: false,
  },
]

describe('exports', () => {
  it('CSV Libib : colonnes de Libib, relisible par notre propre import Libib', () => {
    const text = toLibibCsv(books, { series, owners })
    const rows = parseCsv(text)
    expect(rows[0]).toEqual([...LIBIB_COLUMNS])
    const row = Object.fromEntries(rows[0].map((c, i) => [c, rows[1][i]]))
    expect(row).toMatchObject({
      title: 'Colomb Pacha',
      creators: 'Fred Duval, Jean-Pierre Pécau',
      first_name: 'Fred',
      last_name: 'Duval',
      ean_isbn13: '9782756035369',
      upc_isbn10: '275603536X',
      group: 'Jour J',
      tags: 'Chez les parents',
      status: 'Completed',
      added: '2026-12-06',
      collection: 'Mes livres',
    })
    expect(rows[2][LIBIB_COLUMNS.indexOf('collection')]).toBe('Léa')
    const back = parseLibibCsv(text)
    expect(back.map((b) => b.title)).toEqual(['Colomb Pacha', 'Tchoupi'])
    expect(back[0].notes).toBe('Prêté, "rendu"')
  })

  it('CSV tableur : en-têtes français, point-virgule, BOM', () => {
    const text = toSpreadsheetCsv(books, { series, owners })
    expect(text.startsWith('﻿Titre;')).toBe(true)
    const rows = parseCsv(text, ';')
    expect(rows[1].slice(0, 7)).toEqual([
      'Colomb Pacha',
      '',
      'Fred Duval, Jean-Pierre Pécau',
      '9782756035369',
      'Jour J',
      '13',
      'Lu',
    ])
    expect(rows[2][rows[0].indexOf('Propriétaire')]).toBe('Léa')
    expect(rows[1][rows[0].indexOf('Prêté à')]).toBe('Paul')
    expect(rows[1][rows[0].indexOf('Prêté le')]).toBe('2026-12-10')
    expect(rows[1][rows[0].indexOf('À rendre le')]).toBe('')
  })
})
