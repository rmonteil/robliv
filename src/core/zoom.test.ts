import { describe, expect, it } from 'vitest'
import { IDENTITY, MAX_SCALE, clampZoom, panBy, toggleZoom, zoomAt } from './zoom'

// Téléphone 400 × 800, couverture 2:3 ajustée en largeur : 400 × 600.
const box = { stageW: 400, stageH: 800, imageW: 400, imageH: 600 }

describe('zoom de la couverture', () => {
  it('ne déplace pas une image entière', () => {
    expect(panBy(IDENTITY, 50, 50, box)).toEqual(IDENTITY)
  })

  it('garde le point visé immobile', () => {
    const z = zoomAt(IDENTITY, 2, 100, 0, box)
    expect(z.scale).toBe(2)
    // Le point à +100 px du centre de l'image (100 / 1) doit rester à +100 px : x + 100 * 2 = 100.
    expect(z.x + 100 * z.scale).toBeCloseTo(100)
  })

  it('borne l’échelle', () => {
    expect(zoomAt(IDENTITY, 100, 0, 0, box).scale).toBe(MAX_SCALE)
    expect(zoomAt(IDENTITY, 0.1, 0, 0, box)).toEqual(IDENTITY)
  })

  it('empêche de sortir l’image de l’écran', () => {
    const z = panBy({ scale: 2, x: 0, y: 0 }, 1000, 1000, box)
    // 800 × 1200 dans 400 × 800 : marge de 200 px en x et en y.
    expect(z).toEqual({ scale: 2, x: 200, y: 200 })
  })

  it('recentre quand on dézoome', () => {
    expect(clampZoom({ scale: 1, x: 120, y: -40 }, box)).toEqual(IDENTITY)
  })

  it('double appui : agrandit puis revient', () => {
    const z = toggleZoom(IDENTITY, 0, 0, box)
    expect(z.scale).toBe(2.5)
    expect(toggleZoom(z, 0, 0, box)).toEqual(IDENTITY)
  })
})
