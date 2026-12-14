import { describe, expect, it } from 'vitest'
import { matchesSeries, sortBooks } from './librarySort'
import type { Book, Series } from './types'

const book = (p: Partial<Book>): Book => ({
  id: p.title ?? 'x',
  title: '',
  authors: [],
  status: 'to-read',
  metaState: 'manual',
  addedAt: 0,
  updatedAt: 0,
  deleted: false,
  ...p,
})
const series = new Map<string, Series>([
  ['s1', { id: 's1', name: 'Jour J', normalizedName: 'jour j', updatedAt: 0, deleted: false }],
  ['s2', { id: 's2', name: 'Astérix', normalizedName: 'asterix', updatedAt: 0, deleted: false }],
])
const books = [
  book({ title: 'Hors série', addedAt: 3, status: 'read' }),
  book({ title: 'Jour J 10', seriesId: 's1', seriesNumber: 10, addedAt: 1, authors: ['Duval'] }),
  book({ title: 'Jour J 2', seriesId: 's1', seriesNumber: 2, addedAt: 2, authors: ['Duval'] }),
  book({
    title: 'Astérix 1',
    seriesId: 's2',
    seriesNumber: 1,
    addedAt: 4,
    status: 'reading',
    authors: ['Goscinny'],
    seriesToConfirm: true,
  }),
]
const titles = (b: Book[]) => b.map((x) => x.title)

describe('tri et filtres', () => {
  it('trie par série puis numéro, hors série à la fin', () => {
    expect(titles(sortBooks(books, 'series', series))).toEqual([
      'Astérix 1',
      'Jour J 2',
      'Jour J 10',
      'Hors série',
    ])
  })
  it('trie par date d’ajout, statut et auteur', () => {
    expect(titles(sortBooks(books, 'oldest', series))[0]).toBe('Jour J 10')
    expect(titles(sortBooks(books, 'recent', series))[0]).toBe('Astérix 1')
    expect(titles(sortBooks(books, 'status', series))[0]).toBe('Astérix 1')
    expect(titles(sortBooks(books, 'author', series))).toEqual([
      'Jour J 2',
      'Jour J 10',
      'Astérix 1',
      'Hors série',
    ])
  })
  it('filtre par série', () => {
    expect(books.filter((b) => matchesSeries(b, 'none')).map((b) => b.title)).toEqual([
      'Hors série',
    ])
    expect(books.filter((b) => matchesSeries(b, 'confirm')).length).toBe(1)
    expect(books.filter((b) => matchesSeries(b, 's1')).length).toBe(2)
  })
})
