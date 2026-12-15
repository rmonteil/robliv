import { parseCsv } from './csv'
import { normalizeIsbn } from './isbn'
import type { Book, ReadStatus } from './types'

export type LibibBook = Pick<Book, 'title' | 'authors' | 'status' | 'metaState'> &
  Partial<
    Pick<
      Book,
      | 'isbn13'
      | 'publisher'
      | 'publishedDate'
      | 'description'
      | 'notes'
      | 'rating'
      | 'addedAt'
      | 'readAt'
      | 'pages'
      | 'seriesHints'
    >
  >

/**
 * Lit un export CSV de Libib. Les colonnes sont repérées par leur nom,
 * pour tolérer les variantes d'export.
 */
export function parseLibibCsv(text: string): LibibBook[] {
  const rows = parseCsv(text)
  if (rows.length < 2) return []
  const header = rows[0].map((h) => h.trim().toLowerCase().replace(/\s+/g, '_'))
  const col = (...names: string[]) => header.findIndex((h) => names.includes(h))
  const idx = {
    type: col('item_type', 'type'),
    title: col('title'),
    creators: col('creators', 'authors', 'author'),
    first: col('first_name'),
    last: col('last_name'),
    isbn13: col('ean_isbn13', 'isbn13', 'isbn', 'ean'),
    isbn10: col('upc_isbn10', 'isbn10'),
    description: col('description'),
    publisher: col('publisher'),
    date: col('publish_date', 'published'),
    notes: col('notes'),
    group: col('group'),
    length: col('length', 'pages'),
    rating: col('rating'),
    status: col('status'),
    added: col('added', 'date_added'),
    completed: col('completed'),
  }
  if (idx.title < 0)
    throw new Error('Colonne « title » introuvable : ce n’est pas un export Libib.')

  const get = (r: string[], i: number) => (i >= 0 ? decodeEntities((r[i] ?? '').trim()) : '')
  const books: LibibBook[] = []
  for (const r of rows.slice(1)) {
    const type = get(r, idx.type).toLowerCase()
    if (type && type !== 'book' && type !== 'books' && type !== 'livre') continue
    const title = get(r, idx.title)
    const isbn13 =
      normalizeIsbn(get(r, idx.isbn13)) ?? normalizeIsbn(get(r, idx.isbn10)) ?? undefined
    if (!title && !isbn13) continue

    let authors = splitCreators(get(r, idx.creators))
    if (!authors.length) {
      const name = [get(r, idx.first), get(r, idx.last)].filter(Boolean).join(' ')
      if (name) authors = [name]
    }
    const rating = Number(get(r, idx.rating))
    const pages = Number(get(r, idx.length))
    const group = get(r, idx.group)
    const added = Date.parse(get(r, idx.added))
    const completed = Date.parse(get(r, idx.completed))
    books.push({
      title,
      authors,
      isbn13,
      publisher: get(r, idx.publisher) || undefined,
      publishedDate: get(r, idx.date).match(/\b\d{4}\b/)?.[0],
      description: get(r, idx.description) || undefined,
      notes: get(r, idx.notes) || undefined,
      rating: rating >= 1 && rating <= 5 ? Math.round(rating) : undefined,
      status: mapStatus(get(r, idx.status)),
      addedAt: Number.isFinite(added) ? added : undefined,
      readAt: Number.isFinite(completed) ? completed : undefined,
      pages: pages > 0 ? pages : undefined,
      // Le « groupe » Libib est un regroupement choisi par l'utilisateur : une série.
      seriesHints: group ? [{ name: group, source: 'libib' }] : undefined,
      // Avec un ISBN, on complète en ligne (couverture, série BnF) sans écraser l'export.
      metaState: isbn13 ? 'pending' : 'manual',
    })
  }
  return books
}

function decodeEntities(s: string): string {
  return s
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
}

function mapStatus(raw: string): ReadStatus {
  const s = raw.toLowerCase()
  if (/complet|finish|read|lu\b|termin/.test(s) && !/not|unread|non/.test(s)) return 'read'
  if (/progress|reading|cours/.test(s)) return 'reading'
  return 'to-read'
}

/** « René Goscinny, Albert Uderzo » → 2 auteurs ; « Goscinny, René » → « René Goscinny ». */
export function splitCreators(raw: string): string[] {
  if (!raw) return []
  const parts = raw
    .split(/\s*[;|]\s*/)
    .flatMap((p) => p.split(/\s*,\s*/))
    .filter(Boolean)
  if (parts.length === 2 && !/\s/.test(parts[0]) && !/\s/.test(parts[1])) {
    return [`${parts[1]} ${parts[0]}`]
  }
  return parts
}
