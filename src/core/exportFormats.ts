import { toDateInput } from './loans'
import { ME_ID, STATUS_LABELS, type Book, type Owner, type ReadStatus, type Series } from './types'

/** Champ CSV : entre guillemets si besoin (séparateur, guillemet, retour à la ligne). */
function cell(v: unknown, sep: string): string {
  const s = v === undefined || v === null ? '' : String(v)
  return s.includes(sep) || /["\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
function csv(rows: unknown[][], sep: string): string {
  return rows.map((r) => r.map((v) => cell(v, sep)).join(sep)).join('\r\n') + '\r\n'
}
const day = (t: number) => new Date(t).toISOString().slice(0, 10)

export interface ExportContext {
  series: Series[]
  owners: Owner[]
}

function lookups(ctx: ExportContext) {
  const series = new Map(ctx.series.map((s) => [s.id, s.name]))
  const owners = new Map(ctx.owners.map((o) => [o.id, o.name]))
  return {
    seriesName: (b: Book) => (b.seriesId ? (series.get(b.seriesId) ?? '') : ''),
    ownerName: (b: Book) => owners.get(b.ownerId ?? ME_ID) ?? '',
  }
}

/** Colonnes d'un export Libib (dans l'ordre de Libib), pour réimporter dans Libib. */
export const LIBIB_COLUMNS = [
  'id', 'item_type', 'title', 'creators', 'first_name', 'last_name', 'collection',
  'ean_isbn13', 'upc_isbn10', 'description', 'publisher', 'publish_date', 'group', 'tags',
  'notes', 'price', 'length', 'number_of_discs', 'number_of_players', 'age_group', 'ensemble',
  'aspect_ratio', 'esrb', 'rating', 'review', 'review_date', 'status', 'began', 'completed',
  'added', 'copies',
] as const // prettier-ignore

const LIBIB_STATUS: Record<ReadStatus, string> = {
  'to-read': 'Not Begun',
  reading: 'In Progress',
  read: 'Completed',
}

function isbn10(isbn13?: string): string {
  if (!isbn13?.startsWith('978')) return ''
  const core = isbn13.slice(3, 12)
  const sum = [...core].reduce((s, d, i) => s + Number(d) * (10 - i), 0)
  const check = (11 - (sum % 11)) % 11
  return core + (check === 10 ? 'X' : String(check))
}

/** CSV au format Libib : le propriétaire devient la collection, le lieu une étiquette. */
export function toLibibCsv(books: Book[], ctx: ExportContext): string {
  const { seriesName, ownerName } = lookups(ctx)
  const rows = books.map((b) => {
    const first = b.authors[0] ?? ''
    const parts = first.split(' ')
    const row: Record<(typeof LIBIB_COLUMNS)[number], unknown> = {
      id: '',
      item_type: 'book',
      title: b.title,
      creators: b.authors.join(', '),
      first_name: parts.length > 1 ? parts.slice(0, -1).join(' ') : '',
      last_name: parts.at(-1) ?? '',
      collection: (b.ownerId ?? ME_ID) === ME_ID ? 'Mes livres' : ownerName(b),
      ean_isbn13: b.isbn13 ?? '',
      upc_isbn10: isbn10(b.isbn13),
      description: b.description ?? '',
      publisher: b.publisher ?? '',
      publish_date: b.publishedDate ?? '',
      group: seriesName(b),
      tags: b.location ?? '',
      notes: b.notes ?? '',
      price: '',
      length: b.pages ?? '',
      number_of_discs: '',
      number_of_players: '',
      age_group: '',
      ensemble: '',
      aspect_ratio: '',
      esrb: '',
      rating: b.rating ?? '',
      review: '',
      review_date: '',
      status: LIBIB_STATUS[b.status],
      began: '',
      completed: b.readAt ? day(b.readAt) : '',
      added: day(b.addedAt),
      copies: 1,
    }
    return LIBIB_COLUMNS.map((c) => row[c])
  })
  return csv([[...LIBIB_COLUMNS], ...rows], ',')
}

/** CSV pour tableur (Excel, LibreOffice) : en-têtes en français, « ; », BOM UTF-8. */
export function toSpreadsheetCsv(books: Book[], ctx: ExportContext): string {
  const { seriesName, ownerName } = lookups(ctx)
  const header = [
    'Titre', 'Sous-titre', 'Auteurs', 'ISBN', 'Série', 'Tome', 'Statut', 'Note', 'Propriétaire',
    'Où', 'Prêté à', 'Prêté le', 'À rendre le', 'Éditeur', 'Année', 'Pages', 'Langue', 'Ajouté le', 'Notes',
  ] // prettier-ignore
  const rows = books.map((b) => [
    b.title,
    b.subtitle ?? '',
    b.authors.join(', '),
    b.isbn13 ?? '',
    seriesName(b),
    b.seriesNumber ?? '',
    STATUS_LABELS[b.status],
    b.rating ?? '',
    ownerName(b),
    b.location ?? '',
    b.loan?.to ?? '',
    toDateInput(b.loan?.since),
    toDateInput(b.loan?.due),
    b.publisher ?? '',
    b.publishedDate ?? '',
    b.pages ?? '',
    b.language ?? '',
    day(b.addedAt),
    b.notes ?? '',
  ])
  return '﻿' + csv([header, ...rows], ';')
}
