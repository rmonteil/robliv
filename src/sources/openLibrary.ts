import type { BookMetadata } from '../core/types'
import { defaultFetchText, yearOf, type FetchText } from './http'

export function openLibraryUrl(isbn13: string): string {
  return `https://openlibrary.org/api/books?bibkeys=ISBN:${isbn13}&jscmd=data&format=json`
}

interface OLBook {
  title?: string
  subtitle?: string
  authors?: { name: string }[]
  publishers?: { name: string }[]
  publish_date?: string
  number_of_pages?: number
  cover?: { small?: string; medium?: string; large?: string }
}

export function parseOpenLibrary(json: string, isbn13: string): BookMetadata | null {
  const data = JSON.parse(json) as Record<string, OLBook>
  const b = data[`ISBN:${isbn13}`]
  if (!b?.title) return null
  return {
    title: b.title,
    subtitle: b.subtitle,
    authors: b.authors?.map((a) => a.name),
    publisher: b.publishers?.[0]?.name,
    publishedDate: yearOf(b.publish_date),
    pages: b.number_of_pages,
    coverUrl: b.cover?.medium ?? b.cover?.large,
  }
}

export async function lookupOpenLibrary(
  isbn13: string,
  fetchText: FetchText = defaultFetchText,
): Promise<BookMetadata | null> {
  const res = await fetchText(openLibraryUrl(isbn13))
  if (res.status !== 200) throw new Error(`Open Library HTTP ${res.status}`)
  return parseOpenLibrary(res.text, isbn13)
}
