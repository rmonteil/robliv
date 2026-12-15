import type { Book, NewVolume, Series } from './types'

export const CHECK_EVERY = 7 * 86_400_000

export interface FoundVolume {
  number: number
  title?: string
  isbn?: string
  year?: string
}

/** Plus grand numéro possédé (entier) dans une série. */
export function ownedMax(books: Book[], seriesId: string): number {
  let max = 0
  for (const b of books) {
    if (b.seriesId === seriesId && b.seriesNumber !== undefined && b.seriesNumber > max)
      max = Math.floor(b.seriesNumber)
  }
  return max
}

/** Tomes parus à signaler : au-delà du dernier possédé, et pas ignorés. */
export function pendingVolumes(series: Series, books: Book[]): NewVolume[] {
  const max = ownedMax(books, series.id)
  const dismissed = new Set(series.dismissedVolumes ?? [])
  return (series.newVolumes ?? []).filter((v) => v.number > max && !dismissed.has(v.number))
}

/** Série à vérifier : au moins un tome numéroté avec ISBN, et pas vérifiée depuis une semaine. */
export function dueForCheck(series: Series, books: Book[], now = Date.now()): boolean {
  if (series.volumesCheckedAt && now - series.volumesCheckedAt < CHECK_EVERY) return false
  return books.some(
    (b) =>
      b.seriesId === series.id && b.seriesNumber !== undefined && (b.isbn13 || series.bnfSetId),
  )
}

/**
 * Intègre le résultat d'une vérification.
 * - Première vérification (aucune référence) : les tomes trouvés sont listés dans la série
 *   mais ne déclenchent pas de notification.
 * - Ensuite : `fresh` = numéros jamais vus, au-delà du dernier possédé → notification.
 */
export function applyVolumeCheck(
  series: Series,
  found: FoundVolume[],
  owned: number,
  now = Date.now(),
): { changes: Partial<Series>; fresh: NewVolume[] } {
  const first = series.volumesSeenMax === undefined
  const seen = series.volumesSeenMax ?? 0
  const dismissed = new Set(series.dismissedVolumes ?? [])
  const list = new Map(
    (series.newVolumes ?? []).filter((v) => v.number > owned).map((v) => [v.number, v]),
  )
  const fresh: NewVolume[] = []
  for (const f of found) {
    if (!Number.isInteger(f.number) || f.number <= owned || dismissed.has(f.number)) continue
    if (list.has(f.number)) continue
    const v: NewVolume = { ...f, foundAt: now }
    list.set(f.number, v)
    if (!first && f.number > seen) fresh.push(v)
  }
  const maxFound = Math.max(0, ...found.map((f) => f.number))
  const newVolumes = [...list.values()].sort((a, b) => a.number - b.number)
  return {
    changes: {
      volumesSeenMax: Math.max(seen, maxFound, owned),
      newVolumes: newVolumes.length ? newVolumes : undefined,
      volumesCheckedAt: now,
    },
    fresh,
  }
}
