import { describe, expect, it } from 'vitest'
import { mergeRecords } from './mergeRecords'

describe('mergeRecords', () => {
  it('ajoute les nouveaux, remplace les plus récents, garde les locaux plus récents', () => {
    const local = [
      { id: 'a', updatedAt: 10, v: 'a-local' },
      { id: 'b', updatedAt: 30, v: 'b-local' },
    ]
    const incoming = [
      { id: 'a', updatedAt: 20, v: 'a-remote' },
      { id: 'b', updatedAt: 20, v: 'b-remote' },
      { id: 'c', updatedAt: 5, v: 'c-remote' },
    ]
    const r = mergeRecords(local, incoming)
    expect(r.toApply.map((x) => x.v)).toEqual(['a-remote', 'c-remote'])
    expect(r.keptLocal).toBe(1)
  })

  it('à égalité, garde la version locale', () => {
    const r = mergeRecords([{ id: 'a', updatedAt: 1 }], [{ id: 'a', updatedAt: 1 }])
    expect(r.toApply).toHaveLength(0)
  })
})
