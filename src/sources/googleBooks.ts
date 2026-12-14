import type { BookMetadata } from '../core/types'
import { defaultFetchText, type FetchText } from './http'

/** Clé API optionnelle (VITE_GOOGLE_BOOKS_KEY) : sans clé, le quota est partagé et vite épuisé. */
const KEY = import.meta.env.VITE_GOOGLE_BOOKS_KEY as string | undefined

/**
 * La clé est restreinte au site robliv.robinmonteil.fr (en-tête Referer). Le navigateur l'envoie
 * tout seul ; l'app Android passe par la couche HTTP native, qui ne l'envoie pas : on le fixe ici
 * (le navigateur ignore cet en-tête s'il est fourni par le script).
 */
const REFERER = { Referer: 'https://robliv.robinmonteil.fr/' }

export function googleBooksUrl(isbn13: string, key = KEY): string {
  return `https://www.googleapis.com/books/v1/volumes?q=isbn:${isbn13}&country=FR${key ? `&key=${key}` : ''}`
}

interface GVolume {
  volumeInfo?: {
    title?: string
    subtitle?: string
    authors?: string[]
    publisher?: string
    publishedDate?: string
    pageCount?: number
    language?: string
    description?: string
    imageLinks?: { thumbnail?: string; smallThumbnail?: string }
  }
}

export function parseGoogleBooks(json: string): BookMetadata | null {
  const data = JSON.parse(json) as { totalItems?: number; items?: GVolume[] }
  const v = data.items?.[0]?.volumeInfo
  if (!v?.title) return null
  const thumb = v.imageLinks?.thumbnail ?? v.imageLinks?.smallThumbnail
  return {
    title: v.title,
    subtitle: v.subtitle,
    authors: v.authors,
    publisher: v.publisher,
    publishedDate: v.publishedDate?.slice(0, 4),
    pages: v.pageCount || undefined,
    language: v.language,
    description: v.description,
    coverUrl: thumb?.replace(/^http:/, 'https:').replace('&edge=curl', ''),
  }
}

export async function lookupGoogleBooks(
  isbn13: string,
  fetchText: FetchText = defaultFetchText,
): Promise<BookMetadata | null> {
  const res = await fetchText(googleBooksUrl(isbn13), REFERER)
  if (res.status !== 200) throw new Error(`Google Books HTTP ${res.status}`)
  return parseGoogleBooks(res.text)
}
