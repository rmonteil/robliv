import { isOverdue } from './loans'
import { ME_ID, STATUS_LABELS, type Book, type Owner, type ReadStatus, type Series } from './types'

export interface Bar {
  label: string
  count: number
}

export interface MonthBar extends Bar {
  /** AAAA-MM */
  key: string
}

export interface LibraryStats {
  total: number
  byStatus: (Bar & { status: ReadStatus })[]
  /** Part des livres lus, 0–100. */
  readPct: number
  pagesRead: number
  loaned: number
  overdue: number
  seriesCount: number
  byOwner: Bar[]
  byLocation: Bar[]
  topAuthors: Bar[]
  topSeries: Bar[]
  /** Ajouts des 12 derniers mois, du plus ancien au plus récent (mois vides compris). */
  perMonth: MonthBar[]
}

function countBy(books: Book[], key: (b: Book) => string | undefined): Bar[] {
  const m = new Map<string, Bar>()
  for (const b of books) {
    const label = key(b)?.trim()
    if (!label) continue
    const k = label.toLocaleLowerCase('fr')
    const bar = m.get(k)
    if (bar) bar.count++
    else m.set(k, { label, count: 1 })
  }
  return [...m.values()].sort(
    (a, b) => b.count - a.count || a.label.localeCompare(b.label, 'fr', { numeric: true }),
  )
}

const monthKey = (t: number) => {
  const d = new Date(t)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

export function computeStats(
  books: Book[],
  ctx: { series: Series[]; owners: Owner[] },
  now = Date.now(),
): LibraryStats {
  const total = books.length
  const byStatus = (Object.keys(STATUS_LABELS) as ReadStatus[]).map((status) => ({
    status,
    label: STATUS_LABELS[status],
    count: books.filter((b) => b.status === status).length,
  }))
  const read = books.filter((b) => b.status === 'read')
  const ownerNames = new Map(ctx.owners.map((o) => [o.id, o.name]))
  const seriesNames = new Map(ctx.series.map((s) => [s.id, s.name]))

  const months: MonthBar[] = []
  const d = new Date(now)
  d.setDate(1)
  for (let i = 11; i >= 0; i--) {
    const m = new Date(d.getFullYear(), d.getMonth() - i, 1)
    months.push({
      key: monthKey(m.getTime()),
      label: m.toLocaleDateString('fr-FR', { month: 'short', year: 'numeric' }),
      count: 0,
    })
  }
  const byKey = new Map(months.map((m) => [m.key, m]))
  for (const b of books) {
    const m = byKey.get(monthKey(b.addedAt))
    if (m) m.count++
  }

  const inSeries = books.filter((b) => b.seriesId && seriesNames.has(b.seriesId))
  return {
    total,
    byStatus,
    readPct: total ? Math.round((read.length / total) * 100) : 0,
    pagesRead: read.reduce((s, b) => s + (b.pages ?? 0), 0),
    loaned: books.filter((b) => b.loan).length,
    overdue: books.filter((b) => isOverdue(b.loan, now)).length,
    seriesCount: new Set(inSeries.map((b) => b.seriesId)).size,
    byOwner: countBy(books, (b) => ownerNames.get(b.ownerId ?? ME_ID) ?? 'Moi'),
    byLocation: countBy(books, (b) => b.location || 'Lieu non précisé'),
    topAuthors: countBy(
      books.filter((b) => b.authors.length),
      (b) => b.authors[0],
    ).slice(0, 10),
    topSeries: countBy(inSeries, (b) => seriesNames.get(b.seriesId!)).slice(0, 10),
    perMonth: months,
  }
}
