import { isbn13To10 } from '../core/isbn'
import { BNF_SRU, children, sub } from './bnf'
import { clean, yearOf } from './http'

/**
 * Tomes d'une série à la BnF, par l'ensemble éditorial (zone UNIMARC 461, identifiant $0).
 * Méthode mesurée sur les séries de Robin : voir /mnt/project-files/robliv/series-new/README.md.
 * On ne cherche jamais par titre : les rééditions ont chacune leur propre ensemble.
 */

export interface BnfVolume {
  number: number
  title?: string
  isbn?: string
  year?: string
}

export type FetchXml = (url: string) => Promise<string>

function sru(query: string, max: number): string {
  return `${BNF_SRU}?version=1.2&operation=searchRetrieve&recordSchema=unimarcXchange&maximumRecords=${max}&query=${encodeURIComponent(query)}`
}

export const isbnQueryUrl = (isbn: string) => sru(`bib.isbn all "${isbn}"`, 1)
export const setQueryUrl = (setId: string, years: number[]) =>
  sru(`bib.ens2bib all "${setId}" and bib.date any "${years.join(' ')}"`, 100)

function records(xml: string): Element[] {
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  return children(doc, 'record').filter((r) => children(r, 'datafield').length > 0)
}

const field = (r: Element, tag: string) =>
  children(r, 'datafield').filter((f) => f.getAttribute('tag') === tag)

/** Identifiant d'ensemble (461$0) de la notice d'un tome, s'il y en a un. */
export function parseSetId(xml: string): string | undefined {
  const r = records(xml)[0]
  if (!r) return undefined
  for (const f of field(r, '461')) {
    const id = sub(f, '0')?.trim()
    if (id && /^\d+$/.test(id)) return id
  }
  return undefined
}

/**
 * Tomes numérotés de l'ensemble `setId` : numéro entier lu en 461$v (« 01 » → 1).
 * Ignore les notices sans numéro (hors-série) et garde un seul tome par numéro.
 */
export function parseSetVolumes(xml: string, setId: string): BnfVolume[] {
  const byNumber = new Map<number, BnfVolume>()
  for (const r of records(xml)) {
    const link = field(r, '461').find((f) => sub(f, '0')?.trim() === setId)
    const raw = sub(link, 'v')?.trim()
    if (!raw || !/^\d+$/.test(raw)) continue
    const number = Number(raw)
    const f200 = field(r, '200')[0]
    const title = clean(sub(f200, 'i')) ?? clean(sub(f200, 'a'))
    const isbn = sub(field(r, '010')[0], 'a')?.replace(/[^\dX]/gi, '')
    const pub = field(r, '214')[0] ?? field(r, '210')[0]
    const vol: BnfVolume = { number, title, isbn: isbn || undefined, year: yearOf(sub(pub, 'd')) }
    const prev = byNumber.get(number)
    if (!prev || (!prev.isbn && vol.isbn)) byNumber.set(number, vol)
  }
  return [...byNumber.values()].sort((a, b) => a.number - b.number)
}

/** Trouve l'ensemble BnF d'une série à partir des ISBN de ses tomes (le plus récent d'abord). */
export async function findSetId(isbns: string[], fetchXml: FetchXml): Promise<string | undefined> {
  for (const isbn of isbns.slice(0, 3)) {
    let id = parseSetId(await fetchXml(isbnQueryUrl(isbn)))
    const isbn10 = id ? undefined : isbn13To10(isbn)
    if (isbn10) id = parseSetId(await fetchXml(isbnQueryUrl(isbn10)))
    if (id) return id
  }
  return undefined
}

/** Tomes de l'ensemble parus l'année courante et la précédente. */
export async function recentVolumes(
  setId: string,
  fetchXml: FetchXml,
  now = Date.now(),
): Promise<BnfVolume[]> {
  const y = new Date(now).getFullYear()
  return parseSetVolumes(await fetchXml(setQueryUrl(setId, [y - 1, y])), setId)
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** La BnF répond en 5 à 7 s et coupe souvent : délai long et plusieurs essais espacés. */
export const patientFetchXml: FetchXml = async (url) => {
  let last: unknown
  for (let attempt = 0; attempt < 4; attempt++) {
    if (attempt) await sleep(2000 * 2 ** attempt)
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(60_000) })
      if (res.status === 200) return await res.text()
      last = new Error(`BnF HTTP ${res.status}`)
    } catch (e) {
      last = e
      if (!navigator.onLine) break
    }
  }
  throw last
}
