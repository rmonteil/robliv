import { describe, expect, it } from 'vitest'
import { locationsOf, placesOf, sameLocation } from './locations'
import type { Book, Place } from './types'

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

  it('ajoute les lieux créés dans les réglages, sans doublon ni lieu supprimé', () => {
    const p = (name: string, deleted = false) =>
      ({ id: name.toLowerCase(), name, updatedAt: 1, deleted }) as Place
    expect(
      placesOf(
        [b('Grenier'), b('Grenier')],
        [p('grenier'), p('Cave'), p('Bureau'), p('Garage', true)],
      ),
    ).toEqual([
      { name: 'Grenier', count: 2 },
      { name: 'Bureau', count: 0 },
      { name: 'Cave', count: 0 },
    ])
  })
})
