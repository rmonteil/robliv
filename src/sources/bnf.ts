import { isbn13To10 } from '../core/isbn'
import type { BookMetadata, SeriesHint } from '../core/types'
import { clean, defaultFetchText, yearOf, type FetchText } from './http'

/**
 * Catalogue général de la BnF, service SRU, notices UNIMARC.
 * https://www.bnf.fr/fr/service-sru-catalogue-general-de-la-bnf
 */
export const BNF_SRU = 'https://catalogue.bnf.fr/api/SRU'

export function bnfUrl(isbn: string, base = BNF_SRU): string {
  const q = encodeURIComponent(`bib.isbn all "${isbn}"`)
  return `${base}?version=1.2&operation=searchRetrieve&query=${q}&recordSchema=unimarcXchange&maximumRecords=1`
}

type Fields = Map<string, Element[]>

export function children(el: Element | Document, localName: string): Element[] {
  return Array.from(el.getElementsByTagName('*')).filter((e) => e.localName === localName)
}

export function sub(field: Element | undefined, code: string): string | undefined {
  if (!field) return undefined
  const s = children(field, 'subfield').find((e) => e.getAttribute('code') === code)
  return s?.textContent ?? undefined
}

function subs(field: Element, code: string): string[] {
  return children(field, 'subfield')
    .filter((e) => e.getAttribute('code') === code)
    .map((e) => e.textContent ?? '')
}

export function toNumber(raw: string | undefined): number | undefined {
  const m = raw?.match(/\d+(?:[.,]\d+)?/)
  return m ? Number(m[0].replace(',', '.')) : undefined
}

function person(field: Element): string | undefined {
  const last = clean(sub(field, 'a'))
  const first = clean(sub(field, 'b'))
  if (!last) return undefined
  return first ? `${first} ${last}` : last
}

export function parseBnf(xml: string): BookMetadata | null {
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  const record = children(doc, 'record').find((r) => children(r, 'datafield').length > 0)
  if (!record) return null

  const fields: Fields = new Map()
  for (const f of children(record, 'datafield')) {
    const tag = f.getAttribute('tag') ?? ''
    fields.set(tag, [...(fields.get(tag) ?? []), f])
  }
  const first = (tag: string) => fields.get(tag)?.[0]

  const meta: BookMetadata = {}
  const ark = record.getAttribute('id')
  if (ark?.startsWith('ark:/')) meta.bnfArk = ark
  const hints: SeriesHint[] = []

  // 200 : titre. Pour les BD, $a = série, $h = numéro, $i = titre du tome.
  const f200 = first('200')
  const a = clean(sub(f200, 'a'))
  const h = clean(sub(f200, 'h'))
  const i = clean(sub(f200, 'i'))
  if (i) {
    meta.title = i
    if (a) hints.push({ name: a, number: toNumber(h), source: 'bnf-200' })
  } else {
    meta.title = a
  }
  meta.subtitle = clean(sub(f200, 'e'))

  // 461 : ensemble parent (série) avec numéro ; 225 : collection.
  for (const f of fields.get('461') ?? []) {
    const name = clean(sub(f, 't'))
    if (name) hints.push({ name, number: toNumber(sub(f, 'v')), source: 'bnf-461' })
  }
  for (const f of fields.get('225') ?? []) {
    const name = clean(sub(f, 'a'))
    if (name) hints.push({ name, number: toNumber(sub(f, 'v')), source: 'bnf-225' })
  }
  if (hints.length) meta.seriesHints = hints

  // 700 : auteur principal, 701 : coauteurs, 702 : autres contributions. Dans 702, on
  // garde auteur (070), dessinateur (440) et auteur adapté (100), pas traducteur ni coloriste.
  const contributor = (f: Element) => ['070', '440', '100'].includes(sub(f, '4') ?? '')
  const authors = [
    ...(fields.get('700') ?? []),
    ...(fields.get('701') ?? []),
    ...(fields.get('702') ?? []).filter(contributor),
  ]
    .map(person)
    .filter((p): p is string => !!p)
  if (authors.length) meta.authors = [...new Set(authors)]

  // 214 (récent) ou 210 : éditeur et date.
  const pub = first('214') ?? first('210')
  if (pub) {
    meta.publisher = clean(subs(pub, 'c')[0])
    meta.publishedDate = yearOf(sub(pub, 'd'))
  }

  const pages = sub(first('215'), 'a')?.match(/(\d+)\s*(?:p\.|pages)/)
  if (pages) meta.pages = Number(pages[1])

  const lang = clean(sub(first('101'), 'a'))
  if (lang) meta.language = lang

  return meta.title ? meta : null
}

export async function lookupBnf(
  isbn13: string,
  fetchText: FetchText = defaultFetchText,
): Promise<BookMetadata | null> {
  const query = async (isbn: string) => {
    const res = await fetchText(bnfUrl(isbn))
    if (res.status !== 200) throw new Error(`BnF HTTP ${res.status}`)
    return parseBnf(res.text)
  }
  const found = await query(isbn13)
  if (found) return found
  // Notices anciennes indexées seulement par l'ISBN-10.
  const isbn10 = isbn13To10(isbn13)
  return isbn10 ? query(isbn10) : null
}
