import type { Book } from './types'

/**
 * Couvertures à essayer dans l'ordre pour un livre, la suivante prenant le relais si l'image
 * ne charge pas. Mesuré sur une vraie bibliothèque (113 livres, surtout français et BD) :
 * Open Library 60, BnF 49 (surtout des BD), Decitre 109 ; ensemble 113/113.
 * Decitre est un CDN commercial sans API publique : dernier recours, et l'URL trouvée est
 * ensuite mémorisée sur le livre pour ne plus le solliciter.
 */
export function coverCandidates(book: Pick<Book, 'coverUrl' | 'isbn13' | 'bnfArk'>): string[] {
  const list: (string | undefined)[] = [book.coverUrl]
  if (book.isbn13) {
    list.push(`https://covers.openlibrary.org/b/isbn/${book.isbn13}-M.jpg?default=false`)
  }
  if (book.bnfArk) {
    list.push(
      `https://catalogue.bnf.fr/couverture?appName=NE&idArk=${encodeURIComponent(book.bnfArk)}&couverture=1`,
    )
  }
  if (book.isbn13) {
    list.push(`https://products-images.di-static.com/image/x/${book.isbn13}-475x500-1.jpg`)
  }
  return [...new Set(list.filter((u): u is string => !!u))]
}

/** Image de remplacement (GIF 1×1, vignette grise Google « pas d'image »), pas une vraie couverture. */
export function isPlaceholder(width: number, height: number): boolean {
  return width < 10 || height < 10 || (width === 128 && height === 170)
}
