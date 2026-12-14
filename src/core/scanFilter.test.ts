import { describe, expect, it } from 'vitest'
import { ScanFilter } from './scanFilter'

describe('ScanFilter', () => {
  it('ignore les codes qui ne sont pas des ISBN', () => {
    const f = new ScanFilter()
    expect(f.accept('3017620422003', 0)).toBeNull() // EAN alimentaire
    expect(f.accept('9782070368228', 0)).toBe('9782070368228')
  })

  it('ignore les relectures rapprochées du même code', () => {
    const f = new ScanFilter(3000)
    expect(f.accept('9782070368228', 0)).toBe('9782070368228')
    expect(f.accept('9782070368228', 500)).toBeNull()
    expect(f.accept('9782070368228', 2000)).toBeNull()
    // Le livre est resté sous la caméra : la fenêtre glisse.
    expect(f.accept('9782070368228', 4500)).toBeNull()
    expect(f.accept('9782070368228', 8000)).toBe('9782070368228')
  })

  it('laisse passer des livres différents à la suite', () => {
    const f = new ScanFilter()
    expect(f.accept('9782070368228', 0)).toBe('9782070368228')
    expect(f.accept('9782207000007', 100)).toBe('9782207000007')
  })
})
