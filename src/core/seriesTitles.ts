import { normalizeSeriesName } from './series'

/**
 * Harmonisation des titres d'une série : chaque tome reçoit un titre construit sur le même
 * modèle, par exemple « {série} - Tome {nn} : {titre} ».
 *
 * Repères du modèle :
 * - {série} : nom de la série ;
 * - {n} : numéro du tome (1, 2, 10) ; {nn} : sur deux chiffres au moins (01, 02, 10) ;
 * - {titre} : titre propre du tome, extrait du titre actuel (sans la série ni le numéro).
 */

export interface TitlePreset {
  pattern: string
  label: string
}

export const TITLE_PRESETS: TitlePreset[] = [
  { pattern: '{série} - Tome {nn} : {titre}', label: 'Série - Tome 01 : Titre' },
  { pattern: '{série} {n} - {titre}', label: 'Série 1 - Titre' },
  { pattern: '{série} T{nn} - {titre}', label: 'Série T01 - Titre' },
  { pattern: '{titre}', label: 'Titre seul' },
]

const WORD = /[\p{L}\p{N}]/u
const SEPARATORS = String.raw`\s\-–—:,.;/|`
const TRIM_START = new RegExp(`^[${SEPARATORS}]+`)
// Pas le point en fin : « …et autres histoires... » le garde.
const TRIM_END = new RegExp(`[${SEPARATORS.replace('.', '')}(\\[]+$`)
// Mot de tomaison : « Tome », « T. », « T03 », « vol. », « n° », « # »…
const VOL_WORD = String.raw`(?:tome|t\.?|vol(?:ume)?\.?|livre|album|[ée]pisode|n°|no\.|#)`
const VOL_NUM = String.raw`0*(\d{1,3}(?:[.,]5)?)(?![\p{L}\p{N}])`
const VOL_ROMAN = String.raw`(?:tome|vol(?:ume)?\.?|livre)\s+[ivxlc]+(?![\p{L}\p{N}])`
const VOL_AT_START = new RegExp(`^(?:${VOL_WORD}\\s*${VOL_NUM}|${VOL_ROMAN})`, 'iu')
const VOL_AT_END = new RegExp(
  `[\\s,(\\[\\-–—:]*(?:${VOL_WORD}\\s*${VOL_NUM}|${VOL_ROMAN})\\s*[)\\]]?$`,
  'iu',
)

function tidy(s: string): string {
  return s.replace(/\s+/g, ' ').replace(TRIM_START, '').replace(TRIM_END, '').trim()
}

/** Ce qui suit le nom de série doit être un séparateur, un numéro de tome ou la fin du titre. */
function followsSeries(rest: string, number?: number): boolean {
  const r = rest.trimStart()
  if (!r || new RegExp(`^[${SEPARATORS}(]`).test(r[0])) return true
  if (VOL_AT_START.test(r)) return true
  return number !== undefined && new RegExp(`^0*${number}(?![\\p{L}\\p{N}])`, 'u').test(r)
}

/** Retire le nom de la série en tête du titre (« La Grande épopée de Picsou - … »). */
function stripSeriesPrefix(title: string, seriesName: string, number?: number): string {
  const target = normalizeSeriesName(seriesName)
  if (!target) return title
  for (let k = title.length; k > 0; k--) {
    if (k < title.length && WORD.test(title[k]) && WORD.test(title[k - 1])) continue
    if (normalizeSeriesName(title.slice(0, k)) !== target) continue
    const rest = title.slice(k)
    return followsSeries(rest, number) ? rest : title
  }
  return title
}

/** Retire « (Nom de la série) » ou « - Nom de la série » en fin de titre. */
function stripSeriesSuffix(title: string, seriesName: string): string {
  const target = normalizeSeriesName(seriesName)
  const paren = /\s*\(([^()]*)\)\s*$/.exec(title)
  if (paren && normalizeSeriesName(paren[1]).includes(target) && paren.index > 0) {
    return title.slice(0, paren.index)
  }
  const dash = /\s+[-–—]\s+([^-–—]+)$/.exec(title)
  if (dash && normalizeSeriesName(dash[1]) === target) return title.slice(0, dash.index)
  return title
}

/**
 * Titre propre d'un tome : le titre actuel sans le nom de la série ni le numéro.
 * « La Grande épopée de Picsou - Tome 02: La Jeunesse de Picsou - 2/2 » → « La Jeunesse de Picsou - 2/2 ».
 * Si rien ne reste (titre = nom de la série), on prend le sous-titre du livre.
 */
export function volumeTitle(
  book: { title: string; subtitle?: string; seriesNumber?: number },
  seriesName: string,
): string {
  let t = book.title.replace(/ /g, ' ').trim()
  t = stripSeriesSuffix(t, seriesName)
  t = tidy(stripSeriesPrefix(t, seriesName, book.seriesNumber))
  const start = VOL_AT_START.exec(t)
  if (start) t = tidy(t.slice(start[0].length))
  else if (book.seriesNumber !== undefined) {
    // « 3 - Titre » juste après le nom de série : on ne retire que le bon numéro.
    const bare = new RegExp(
      `^0*${book.seriesNumber}(?![\\p{L}\\p{N}])(?:\\s*[${SEPARATORS}]|$)`,
      'u',
    )
    const m = bare.exec(t)
    if (m) t = tidy(t.slice(m[0].length))
  }
  const end = VOL_AT_END.exec(t)
  if (end && end.index > 0) t = tidy(t.slice(0, end.index))
  return t || book.subtitle?.trim() || ''
}

function formatNumber(n: number, width: number): string {
  const [int, frac] = String(n).split('.')
  return int.padStart(width, '0') + (frac ? `.${frac}` : '')
}

const TOKEN = /\{\s*(s[ée]rie|nn|n|titre)\s*\}/giu

export function usesNumber(pattern: string): boolean {
  return /\{\s*nn?\s*\}/i.test(pattern)
}

/**
 * Applique le modèle à un tome. Renvoie null quand le modèle ne peut pas s'appliquer
 * (numéro demandé mais inconnu, ou titre vide) : le titre reste alors inchangé.
 */
export function renderTitle(
  pattern: string,
  values: { series: string; number?: number; title: string },
): string | null {
  if (usesNumber(pattern) && values.number === undefined) return null
  const out = pattern.replace(TOKEN, (_, token: string) => {
    const t = token.toLowerCase()
    if (t === 'n') return formatNumber(values.number!, 1)
    if (t === 'nn') return formatNumber(values.number!, 2)
    if (t === 'titre') return values.title
    return values.series
  })
  const clean = tidy(out)
  return clean || null
}

export interface TitleChange {
  id: string
  from: string
  /** Titre proposé ; null si le modèle ne s'applique pas à ce tome. */
  to: string | null
}

type TitledBook = { id: string; title: string; subtitle?: string; seriesNumber?: number }

export function planTitles(
  books: TitledBook[],
  seriesName: string,
  pattern: string,
): TitleChange[] {
  return books.map((b) => ({
    id: b.id,
    from: b.title,
    to: renderTitle(pattern, {
      series: seriesName,
      number: b.seriesNumber,
      title: volumeTitle(b, seriesName),
    }),
  }))
}

/** Comparaison lâche : « Tome 01: X » et « Tome 01 : X » suivent le même modèle. */
function loose(s: string): string {
  return s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
}

/** Le modèle prédéfini que la plupart des titres suivent déjà (le premier à défaut). */
export function guessPreset(books: TitledBook[], seriesName: string): string {
  let best = TITLE_PRESETS[0].pattern
  let bestCount = 0
  for (const { pattern } of TITLE_PRESETS) {
    const count = planTitles(books, seriesName, pattern).filter(
      (c) => c.to !== null && loose(c.to) === loose(c.from),
    ).length
    if (count > bestCount) {
      best = pattern
      bestCount = count
    }
  }
  return best
}
