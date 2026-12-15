import { describe, expect, it } from 'vitest'
import { applyVolumeCheck, dueForCheck, ownedMax, pendingVolumes } from './newVolumes'
import type { Book, Series } from './types'

const series = (p: Partial<Series> = {}): Series => ({
  id: 's',
  name: 'Jour J',
  normalizedName: 'jour j',
  updatedAt: 0,
  deleted: false,
  ...p,
})
const book = (n: number | undefined, p: Partial<Book> = {}): Book => ({
  id: `b${n}`,
  title: 't',
  authors: [],
  status: 'to-read',
  metaState: 'found',
  addedAt: 0,
  updatedAt: 0,
  deleted: false,
  seriesId: 's',
  seriesNumber: n,
  isbn13: '9782413040972',
  ...p,
})

describe('nouveaux tomes', () => {
  it('première vérification : listée, pas de notification', () => {
    const r = applyVolumeCheck(series(), [{ number: 52, title: 'Jeanne' }], 51, 100)
    expect(r.fresh).toEqual([])
    expect(r.changes.newVolumes).toEqual([{ number: 52, title: 'Jeanne', foundAt: 100 }])
    expect(r.changes.volumesSeenMax).toBe(52)
  })

  it('ensuite : notification seulement pour les numéros jamais vus', () => {
    const s = series({ volumesSeenMax: 52, newVolumes: [{ number: 52, foundAt: 1 }] })
    const r = applyVolumeCheck(s, [{ number: 52 }, { number: 53 }], 51, 200)
    expect(r.fresh.map((v) => v.number)).toEqual([53])
    expect(r.changes.newVolumes!.map((v) => v.number)).toEqual([52, 53])
    expect(r.changes.volumesSeenMax).toBe(53)
  })

  it('tome acheté entre-temps ou ignoré : plus signalé', () => {
    const s = series({
      volumesSeenMax: 53,
      newVolumes: [
        { number: 52, foundAt: 1 },
        { number: 53, foundAt: 1 },
      ],
      dismissedVolumes: [53],
    })
    expect(pendingVolumes(s, [book(52)])).toEqual([])
    const r = applyVolumeCheck(s, [{ number: 53 }], 52, 300)
    expect(r.fresh).toEqual([])
    expect(r.changes.newVolumes).toEqual([{ number: 53, foundAt: 1 }])
  })

  it('numéro possédé max et échéance hebdomadaire', () => {
    expect(ownedMax([book(3), book(12), book(undefined), book(40, { seriesId: 'x' })], 's')).toBe(
      12,
    )
    const now = 10 * 86_400_000
    expect(dueForCheck(series(), [book(1)], now)).toBe(true)
    expect(dueForCheck(series({ volumesCheckedAt: now - 86_400_000 }), [book(1)], now)).toBe(false)
    expect(dueForCheck(series(), [book(undefined)], now)).toBe(false)
    expect(dueForCheck(series(), [book(1, { isbn13: undefined })], now)).toBe(false)
  })
})
