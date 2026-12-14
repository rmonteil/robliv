import { describe, expect, it } from 'vitest'
import {
  cleanIsbn,
  isbn10To13,
  isbn13To10,
  isValidIsbn10,
  isValidIsbn13,
  normalizeIsbn,
} from './isbn'

describe('cleanIsbn', () => {
  it('retire les séparateurs et met le X en majuscule', () => {
    expect(cleanIsbn('978-2-07-036822-8')).toBe('9782070368228')
    expect(cleanIsbn(' 2 07 036822 x ')).toBe('207036822X')
  })
})

describe('validation', () => {
  it('valide un ISBN-13 (978 et 979)', () => {
    expect(isValidIsbn13('9782070368228')).toBe(true)
    expect(isValidIsbn13('9791032700006')).toBe(true)
    expect(isValidIsbn13('9782070368229')).toBe(false)
    expect(isValidIsbn13('1234567890128')).toBe(false)
  })

  it('valide un ISBN-10, y compris avec X', () => {
    expect(isValidIsbn10('2207000001')).toBe(true)
    expect(isValidIsbn10('207036822X')).toBe(true)
    expect(isValidIsbn10('2207000002')).toBe(false)
  })
})

describe('normalizeIsbn', () => {
  it('convertit un ISBN-10 en ISBN-13', () => {
    expect(isbn10To13('207036822X')).toBe('9782070368228')
    expect(normalizeIsbn('2-207-00000-1')).toBe('9782207000007')
  })

  it('garde un ISBN-13 valide, avec ou sans séparateurs', () => {
    expect(normalizeIsbn('978 2 07 036822 8')).toBe('9782070368228')
    expect(normalizeIsbn('979-10-327-0000-6')).toBe('9791032700006')
  })

  it('refuse le reste', () => {
    expect(normalizeIsbn('')).toBe(null)
    expect(normalizeIsbn('abc')).toBe(null)
    expect(normalizeIsbn('9791032700007')).toBe(null)
    expect(normalizeIsbn('3017620422003')).toBe(null)
  })
})

describe('isbn13To10', () => {
  it('convertit les 978, refuse les 979', () => {
    expect(isbn13To10('9782205049657')).toBe('2205049658')
    expect(isbn13To10('9782070360024')).toBe('2070360024')
    expect(isbn13To10('9782070368228')).toBe('207036822X')
    expect(isbn13To10('9791032711897')).toBeNull()
  })
})
