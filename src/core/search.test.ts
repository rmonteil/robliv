import { describe, expect, it } from 'vitest'
import { createIndex, fold, searchBooks } from './search'
import type { Book } from './types'

const book = (
  id: string,
  title: string,
  authors: string[] = [],
  extra: Partial<Book> = {},
): Book => ({
  id,
  title,
  authors,
  status: 'to-read',
  metaState: 'found',
  addedAt: 0,
  updatedAt: 0,
  deleted: false,
  ...extra,
})

const books = [
  book('1', "L'Écume des jours", ['Boris Vian']),
  book('2', 'Astérix aux jeux olympiques', ['René Goscinny'], {
    seriesHints: [{ name: 'Astérix', number: 12, source: 'bnf-461' }],
  }),
  book('3', 'Dune', ['Frank Herbert'], { isbn13: '9780441172719' }),
]

describe('recherche', () => {
  const index = createIndex(books)
  const ids = (q: string) => searchBooks(index, books, q).map((b) => b.id)

  it('ignore accents et casse', () => {
    expect(fold('Écume')).toBe('ecume')
    expect(ids('ecume')).toEqual(['1'])
  })

  it('cherche par préfixe, auteur, série et ISBN', () => {
    expect(ids('aste')).toEqual(['2'])
    expect(ids('herbert')).toEqual(['3'])
    expect(ids('9780441')).toEqual(['3'])
  })

  it('tolère une faute de frappe', () => {
    expect(ids('gocinny')).toEqual(['2'])
    expect(ids('herbet')).toEqual(['3'])
  })

  it('renvoie tout pour une requête vide', () => {
    expect(ids('  ')).toEqual(['1', '2', '3'])
  })
})
