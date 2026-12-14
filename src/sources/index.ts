import { fold } from '../core/search'
import type { BookMetadata } from '../core/types'
import { db as defaultDb, type RoblivDB } from '../db/db'
import { lookupBnf } from './bnf'
import { lookupGoogleBooks } from './googleBooks'
import { defaultFetchText, type FetchText } from './http'
import { lookupOpenLibrary } from './openLibrary'

export type SourceName = 'bnf' | 'google' | 'openlibrary'

export interface LookupResult {
  metadata: BookMetadata | null
  sources: SourceName[]
}

const CACHE_TTL = 30 * 24 * 3600 * 1000

/** ISBN publiés en France : préfixes 978-2 et 979-10. */
export function isFrenchIsbn(isbn13: string): boolean {
  return isbn13.startsWith('9782') || isbn13.startsWith('97910')
}

const SCALAR_FIELDS = [
  'title',
  'subtitle',
  'authors',
  'publisher',
  'publishedDate',
  'pages',
  'language',
  'description',
  'bnfArk',
] as const

/**
 * Fusionne champ par champ : la première source (dans l'ordre de priorité)
 * qui fournit un champ gagne. Couvertures : Google puis Open Library.
 * Indices de série : tous conservés, dans l'ordre de priorité.
 */
export function mergeMetadata(
  isbn13: string,
  results: Partial<Record<SourceName, BookMetadata | null>>,
): LookupResult {
  const order: SourceName[] = isFrenchIsbn(isbn13)
    ? ['bnf', 'google', 'openlibrary']
    : ['google', 'openlibrary', 'bnf']
  const found = order.filter((s) => results[s])
  if (!found.length) return { metadata: null, sources: [] }

  const merged: BookMetadata = {}
  for (const field of SCALAR_FIELDS) {
    for (const s of found) {
      const v = results[s]![field]
      if (v !== undefined && v !== '' && !(Array.isArray(v) && !v.length)) {
        ;(merged as Record<string, unknown>)[field] = v
        break
      }
    }
  }
  // Sous-titre identique au titre (fréquent chez Open Library) : inutile.
  if (merged.subtitle && fold(merged.subtitle) === fold(merged.title ?? '')) delete merged.subtitle
  for (const s of ['google', 'openlibrary'] as const) {
    const c = results[s]?.coverUrl
    if (c) {
      merged.coverUrl = c
      break
    }
  }
  const hints = found.flatMap((s) => results[s]!.seriesHints ?? [])
  if (hints.length) merged.seriesHints = hints
  return { metadata: merged, sources: found }
}

/** Interroge les trois sources en parallèle ; une source en échec est ignorée. */
export async function lookupIsbn(
  isbn13: string,
  opts: { fetchText?: FetchText; db?: RoblivDB; useCache?: boolean } = {},
): Promise<LookupResult> {
  const fetchText = opts.fetchText ?? defaultFetchText
  const db = opts.db ?? defaultDb
  if (opts.useCache !== false) {
    const cached = await db.metaCache.get(isbn13)
    if (cached && Date.now() - cached.fetchedAt < CACHE_TTL && cached.metadata) {
      return { metadata: cached.metadata, sources: cached.sources as SourceName[] }
    }
  }

  const [bnf, google, openlibrary] = await Promise.allSettled([
    lookupBnf(isbn13, fetchText),
    lookupGoogleBooks(isbn13, fetchText),
    lookupOpenLibrary(isbn13, fetchText),
  ])
  const value = (r: PromiseSettledResult<BookMetadata | null>) =>
    r.status === 'fulfilled' ? r.value : null
  const allFailed = [bnf, google, openlibrary].every((r) => r.status === 'rejected')
  if (allFailed) throw new Error('Aucune source joignable')

  const result = mergeMetadata(isbn13, {
    bnf: value(bnf),
    google: value(google),
    openlibrary: value(openlibrary),
  })
  // Une source en échec (réseau, quota) : pas de cache, pour réessayer la prochaine fois.
  const anyFailed = [bnf, google, openlibrary].some((r) => r.status === 'rejected')
  if (anyFailed) return result
  await db.metaCache.put({
    isbn13,
    metadata: result.metadata,
    sources: result.sources,
    fetchedAt: Date.now(),
  })
  return result
}
