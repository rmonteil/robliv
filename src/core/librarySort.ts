import { fold } from './search'
import type { Book, ReadStatus, Series } from './types'

export type SortKey = 'recent' | 'oldest' | 'title' | 'author' | 'series' | 'status'

const STATUS_ORDER: Record<ReadStatus, number> = { reading: 0, 'to-read': 1, read: 2 }
const text = (a: string, b: string) => a.localeCompare(b, 'fr', { numeric: true })
const byTitle = (a: Book, b: Book) => text(fold(a.title), fold(b.title))

/** Tri de la bibliothèque. Série : par nom de série puis numéro, livres hors série à la fin. */
export function sortBooks(books: Book[], key: SortKey, series: Map<string, Series>): Book[] {
  const seriesName = (b: Book) => (b.seriesId ? fold(series.get(b.seriesId)?.name ?? '') : '')
  const cmp: Record<SortKey, (a: Book, b: Book) => number> = {
    recent: (a, b) => b.addedAt - a.addedAt,
    oldest: (a, b) => a.addedAt - b.addedAt,
    title: byTitle,
    author: (a, b) =>
      // Livres sans auteur à la fin.
      Number(!a.authors.length) - Number(!b.authors.length) ||
      text(fold(a.authors[0] ?? ''), fold(b.authors[0] ?? '')) ||
      seriesName(a).localeCompare(seriesName(b)) ||
      (a.seriesNumber ?? 0) - (b.seriesNumber ?? 0) ||
      byTitle(a, b),
    series: (a, b) => {
      const sa = seriesName(a)
      const sb = seriesName(b)
      if (!sa !== !sb) return sa ? -1 : 1
      return (
        text(sa, sb) || (a.seriesNumber ?? Infinity) - (b.seriesNumber ?? Infinity) || byTitle(a, b)
      )
    },
    status: (a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || byTitle(a, b),
  }
  return [...books].sort(cmp[key])
}

/** Filtre série d'un livre. */
export function matchesSeries(book: Book, filter: string): boolean {
  switch (filter) {
    case 'all':
      return true
    case 'in':
      return !!book.seriesId
    case 'none':
      return !book.seriesId
    case 'confirm':
      return !!book.seriesId && !!book.seriesToConfirm
    default:
      return book.seriesId === filter
  }
}
