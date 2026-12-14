import { describe, expect, it } from 'vitest'
import { coverCandidates, isPlaceholder } from './covers'

describe('couvertures', () => {
  it('essaie la couverture connue, puis Open Library, BnF et Decitre', () => {
    const urls = coverCandidates({
      coverUrl: 'https://books.google.com/x.jpg',
      isbn13: '9782756035369',
      bnfArk: 'ark:/12148/cb43605871v',
    })
    expect(urls).toEqual([
      'https://books.google.com/x.jpg',
      'https://covers.openlibrary.org/b/isbn/9782756035369-M.jpg?default=false',
      'https://catalogue.bnf.fr/couverture?appName=NE&idArk=ark%3A%2F12148%2Fcb43605871v&couverture=1',
      'https://products-images.di-static.com/image/x/9782756035369-475x500-1.jpg',
    ])
  })

  it('rien à essayer sans couverture ni ISBN', () => {
    expect(coverCandidates({})).toEqual([])
  })

  it('reconnaît les images de remplacement', () => {
    expect(isPlaceholder(1, 1)).toBe(true)
    expect(isPlaceholder(128, 170)).toBe(true)
    expect(isPlaceholder(400, 536)).toBe(false)
  })
})
