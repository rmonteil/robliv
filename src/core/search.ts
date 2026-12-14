import MiniSearch from 'minisearch'
import type { Book } from './types'

/** Minuscules sans accents : « Écume » se trouve en tapant « ecume ». */
export function fold(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
}

export function createIndex(
  books: Book[],
  seriesNames: Map<string, string> = new Map(),
): MiniSearch<Book> {
  const index = new MiniSearch<Book>({
    fields: ['title', 'subtitle', 'authorsText', 'seriesText', 'isbn13', 'publisher'],
    storeFields: [],
    extractField: (doc, field) => {
      if (field === 'authorsText') return doc.authors.join(' ')
      if (field === 'seriesText') {
        const own = doc.seriesId ? (seriesNames.get(doc.seriesId) ?? '') : ''
        return [own, ...(doc.seriesHints ?? []).map((h) => h.name)].join(' ')
      }
      const v = (doc as unknown as Record<string, unknown>)[field]
      return typeof v === 'string' ? v : ''
    },
    processTerm: (term) => fold(term),
    searchOptions: {
      prefix: true,
      fuzzy: (term) => (term.length > 4 ? 0.2 : false),
      boost: { title: 3, authorsText: 2, seriesText: 2 },
      combineWith: 'AND',
    },
  })
  index.addAll(books)
  return index
}

export function searchBooks(index: MiniSearch<Book>, books: Book[], query: string): Book[] {
  const q = query.trim()
  if (!q) return books
  const byId = new Map(books.map((b) => [b.id, b]))
  return index
    .search(q)
    .map((r) => byId.get(r.id as string))
    .filter((b): b is Book => !!b)
}
