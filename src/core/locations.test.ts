import { describe, expect, it } from 'vitest'
import { locationsOf, sameLocation } from './locations'
import type { Book } from './types'

const b = (location?: string) => ({ location }) as Book

describe('lieux', () => {
  it('regroupe sans tenir compte de la casse et trie par fréquence', () => {
    expect(
      locationsOf([b('Chez les parents'), b('maison de campagne'), b('chez les parents '), b()]),
    ).toEqual([
      { name: 'Chez les parents', count: 2 },
      { name: 'maison de campagne', count: 1 },
    ])
    expect(sameLocation('Grenier', ' grenier')).toBe(true)
    expect(sameLocation(undefined, '')).toBe(true)
  })
})
