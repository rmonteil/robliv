import { fold } from './search'
import type { BookMetadata, SeriesHint } from './types'

/**
 * Détection automatique des séries : une suite de règles, de la plus fiable
 * à la plus fragile. La première qui donne un nom de série gagne.
 */

export interface SeriesGuess {
  name: string
  number?: number
  /** high : notice structurée ou « Tome N » explicite ; low : à confirmer. */
  confidence: 'high' | 'low'
  rule: string
}

/** Collections d'éditeur : ce ne sont pas des séries. */
const EDITORIAL_COLLECTIONS = [
  'folio',
  'folio sf',
  'folio policier',
  'folio junior',
  'folio classique',
  'livre de poche',
  'pocket',
  'pocket jeunesse',
  "j'ai lu",
  'points',
  'points seuil',
  '10/18',
  'babel',
  'gf',
  'garnier flammarion',
  'que sais je',
  'librio',
  'rivages noir',
  'serie noire',
  'presence du futur',
  'ailleurs et demain',
  'bibliotheque de la pleiade',
  'milady',
  'bibliotheque verte',
  'bibliotheque rose',
  'classiques hachette',
  'petits classiques larousse',
  'etonnants classiques',
  'litterature',
  'roman',
  'romans',
  'bd',
  'manga',
]

const ARTICLES = /^(l'|le |la |les |un |une |des |the |a |an |der |die |das |el |los |las )/

/** Forme de comparaison : minuscules, sans accents, ponctuation ni article initial. */
export function normalizeSeriesName(name: string): string {
  return fold(name)
    .replace(/[’`]/g, "'")
    .replace(/\s*\((les|le|la|l'|the)\)\s*/g, ' ')
    .trim()
    .replace(ARTICLES, '')
    .replace(/[^a-z0-9']+/g, ' ')
    .replace(/'/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function isEditorialCollection(name: string): boolean {
  const n = normalizeSeriesName(name)
  return EDITORIAL_COLLECTIONS.some((c) => {
    const cn = normalizeSeriesName(c)
    return n === cn || n.startsWith(cn + ' ')
  })
}

function cleanName(name: string): string {
  return name
    .replace(/\s*[-–—:,.;(]+\s*$/, '')
    .replace(/^\s*[-–—:]+\s*/, '')
    .trim()
}

const ROMAN: Record<string, number> = { i: 1, v: 5, x: 10, l: 50, c: 100 }
function romanToInt(s: string): number | undefined {
  const r = s.toLowerCase()
  if (!/^[ivxlc]+$/.test(r)) return undefined
  let total = 0
  for (let i = 0; i < r.length; i++) {
    const v = ROMAN[r[i]]
    const next = ROMAN[r[i + 1]] ?? 0
    total += v < next ? -v : v
  }
  return total
}

function parseNumber(raw: string): number | undefined {
  const n = Number(raw.replace(',', '.'))
  if (Number.isFinite(n)) return n
  return romanToInt(raw)
}

const VOLUME_WORD = String.raw`(?:tome|t\.?|vol\.?|volume|livre|episode|épisode|album|n°|no\.?|#|part|book)`
const NUM = String.raw`(\d+(?:[.,]5)?|[ivxlc]+)`

/**
 * Analyse du titre : « Série, Tome 3 », « Série T03 : Titre », « Série - 3 - Titre »,
 * « Série vol. 3 », « Série 3 » (ce dernier est peu sûr).
 */
export function parseTitle(title: string): SeriesGuess | null {
  const t = title.trim()

  // Mot explicite (tome, T, vol…) suivi d'un numéro.
  const explicit = new RegExp(
    String.raw`^(.+?)[\s,.:\-–—(]*\b${VOLUME_WORD}\s*${NUM}\b\)?(?:\s*[-–—:.,]\s*(.*))?$`,
    'i',
  ).exec(t)
  if (explicit) {
    const name = cleanName(explicit[1])
    const number = parseNumber(explicit[2])
    if (name.length >= 2 && number !== undefined) {
      return { name, number, confidence: 'high', rule: 'titre-tome' }
    }
  }

  // « Série - 3 - Sous-titre » ou « Série 3 : Sous-titre ».
  const dashed = /^(.+?)\s*[-–—]\s*(\d{1,3})\s*[-–—:]\s*(.+)$/.exec(t)
  if (dashed) {
    return {
      name: cleanName(dashed[1]),
      number: Number(dashed[2]),
      confidence: 'low',
      rule: 'titre-tirets',
    }
  }
  const trailing = /^(.+?\D)\s+(\d{1,3})(?:\s*[:.]\s*(.+))?$/.exec(t)
  if (trailing && !/\b(1[5-9]|20)\d\d$/.test(trailing[1] + trailing[2])) {
    const name = cleanName(trailing[1])
    const number = Number(trailing[2])
    if (name.length >= 2 && number > 0 && number < 200) {
      return { name, number, confidence: 'low', rule: 'titre-numero' }
    }
  }
  return null
}

const HINT_RANK: Record<SeriesHint['source'], number> = {
  'bnf-461': 0,
  'bnf-200': 1,
  openlibrary: 2,
  googlebooks: 3,
  'bnf-225': 4,
}

export function guessSeries(meta: Pick<BookMetadata, 'title' | 'seriesHints'>): SeriesGuess | null {
  const hints = [...(meta.seriesHints ?? [])]
    .filter((h) => h.name && !isEditorialCollection(h.name))
    .sort((a, b) => HINT_RANK[a.source] - HINT_RANK[b.source])

  for (const h of hints) {
    if (h.source === 'bnf-225') {
      // Une collection numérotée « raisonnablement » est souvent une série (BD, jeunesse).
      if (h.number === undefined || h.number > 150) continue
      return { name: cleanName(h.name), number: h.number, confidence: 'low', rule: h.source }
    }
    return {
      name: cleanName(h.name),
      number: h.number,
      confidence: h.source.startsWith('bnf') ? 'high' : 'low',
      rule: h.source,
    }
  }
  return meta.title ? parseTitle(meta.title) : null
}

/** Similarité de Dice sur les bigrammes, entre 0 et 1. */
export function similarity(a: string, b: string): number {
  if (a === b) return 1
  if (a.length < 2 || b.length < 2) return 0
  const grams = (s: string) => {
    const m = new Map<string, number>()
    for (let i = 0; i < s.length - 1; i++) {
      const g = s.slice(i, i + 2)
      m.set(g, (m.get(g) ?? 0) + 1)
    }
    return m
  }
  const ga = grams(a)
  const gb = grams(b)
  let inter = 0
  for (const [g, n] of ga) inter += Math.min(n, gb.get(g) ?? 0)
  return (2 * inter) / (a.length - 1 + (b.length - 1))
}

export interface SeriesMatch<T> {
  series: T
  /** exact : même nom normalisé ; sinon rapprochement (préfixe ou ressemblance), à confirmer. */
  exact: boolean
}

/**
 * Cherche une série existante correspondant au nom proposé : même forme normalisée,
 * ou (si `fuzzy`) un nom qui en prolonge un autre (« One Piece - Édition originale »)
 * ou qui lui ressemble fortement (faute de frappe, variante).
 */
export function matchSeries<T extends { id: string; normalizedName: string }>(
  name: string,
  existing: T[],
  fuzzy = true,
): SeriesMatch<T> | undefined {
  const n = normalizeSeriesName(name)
  if (!n) return undefined
  const exact = existing.find((s) => s.normalizedName === n)
  if (exact) return { series: exact, exact: true }
  if (!fuzzy) return undefined
  const prefix = existing.find(
    (s) =>
      s.normalizedName.length >= 4 &&
      n.length >= 4 &&
      (n.startsWith(s.normalizedName + ' ') || s.normalizedName.startsWith(n + ' ')),
  )
  if (prefix) return { series: prefix, exact: false }
  let best: T | undefined
  let bestScore = 0.85
  for (const s of existing) {
    const score = similarity(n, s.normalizedName)
    if (score >= bestScore) {
      best = s
      bestScore = score
    }
  }
  return best ? { series: best, exact: false } : undefined
}

/** Numéros manquants entre 1 et le plus grand possédé (ou le total connu). */
export function missingNumbers(owned: (number | undefined)[], total?: number): number[] {
  const whole = new Set(owned.filter((n): n is number => n !== undefined && Number.isInteger(n)))
  if (!whole.size && !total) return []
  const max = Math.max(total ?? 0, ...whole)
  const missing: number[] = []
  for (let i = 1; i <= max; i++) if (!whole.has(i)) missing.push(i)
  return missing
}

/** « 1–7, 9, 12–13 » */
export function formatRanges(nums: number[]): string {
  const sorted = [...new Set(nums)].sort((a, b) => a - b)
  const parts: string[] = []
  for (let i = 0; i < sorted.length; i++) {
    let j = i
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j] + 1 && Number.isInteger(sorted[j]))
      j++
    parts.push(
      j > i + 1
        ? `${sorted[i]}–${sorted[j]}`
        : j === i + 1
          ? `${sorted[i]}, ${sorted[j]}`
          : `${sorted[i]}`,
    )
    i = j
  }
  return parts.join(', ')
}
