import { describe, expect, it } from 'vitest'
import { computeStats } from './stats'
import type { Book } from './types'

const t = (y: number, m: number) => new Date(y, m - 1, 10).getTime()
let n = 0
const book = (p: Partial<Book>): Book => ({
  id: String(n++),
  title: 'x',
  authors: [],
  status: 'to-read',
  metaState: 'manual',
  addedAt: t(2026, 12),
  updatedAt: 0,
  deleted: false,
  ...p,
})

describe('statistiques', () => {
  const books = [
    book({ status: 'read', pages: 100, authors: ['Hergé'], seriesId: 's1' }),
    book({ status: 'read', pages: 50, authors: ['hergé'], seriesId: 's1', location: 'Maison' }),
    book({ status: 'reading', ownerId: 'o1', loan: { to: 'A', since: 0, due: t(2026, 1) } }),
    book({ addedAt: t(2025, 12), authors: ['Goscinny'] }),
    book({ addedAt: t(2024, 1) }),
  ]
  const s = computeStats(
    books,
    {
      series: [
        { id: 's1', name: 'Tintin', normalizedName: 'tintin', updatedAt: 0, deleted: false },
      ],
      owners: [
        { id: 'me', name: 'Moi', updatedAt: 0, deleted: false },
        { id: 'o1', name: 'Léa', updatedAt: 0, deleted: false },
      ],
    },
    new Date(2026, 11, 15).getTime(),
  )

  it('totaux', () => {
    expect(s.total).toBe(5)
    expect(s.byStatus.map((b) => b.count)).toEqual([2, 1, 2])
    expect(s.readPct).toBe(40)
    expect(s.pagesRead).toBe(150)
    expect(s.loaned).toBe(1)
    expect(s.overdue).toBe(1)
    expect(s.seriesCount).toBe(1)
  })

  it('répartitions triées, sans doublon de casse', () => {
    expect(s.byOwner).toEqual([
      { label: 'Moi', count: 4 },
      { label: 'Léa', count: 1 },
    ])
    expect(s.topAuthors).toEqual([
      { label: 'Hergé', count: 2 },
      { label: 'Goscinny', count: 1 },
    ])
    expect(s.topSeries).toEqual([{ label: 'Tintin', count: 2 }])
    expect(s.byLocation[0]).toEqual({ label: 'Lieu non précisé', count: 4 })
  })

  it('12 mois glissants, mois vides compris', () => {
    expect(s.perMonth).toHaveLength(12)
    expect(s.perMonth[0].key).toBe('2026-01')
    expect(s.perMonth[11]).toMatchObject({ key: '2026-12', count: 3 })
    expect(s.perMonth.reduce((a, m) => a + m.count, 0)).toBe(3)
  })
})
