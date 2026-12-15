/**
 * Calculs du zoom de la visionneuse de couverture (pincement, molette, double appui).
 * L'image est affichée « contenue » et centrée dans la scène ; on lui applique
 * `translate(x, y) scale(scale)` avec l'origine au centre de l'image.
 */
export interface Zoom {
  scale: number
  x: number
  y: number
}

/** Dimensions de la scène (viewport) et de l'image à l'échelle 1 (déjà ajustée à la scène). */
export interface ZoomBox {
  stageW: number
  stageH: number
  imageW: number
  imageH: number
}

export const MIN_SCALE = 1
export const MAX_SCALE = 5
/** Niveau atteint par un double appui. */
export const DOUBLE_TAP_SCALE = 2.5

export const IDENTITY: Zoom = { scale: 1, x: 0, y: 0 }

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

/** Garde l'échelle dans les bornes et empêche de faire sortir l'image de l'écran. */
export function clampZoom(z: Zoom, box: ZoomBox): Zoom {
  const scale = clamp(z.scale, MIN_SCALE, MAX_SCALE)
  const maxX = Math.max(0, (box.imageW * scale - box.stageW) / 2)
  const maxY = Math.max(0, (box.imageH * scale - box.stageH) / 2)
  return { scale, x: clamp(z.x, -maxX, maxX) || 0, y: clamp(z.y, -maxY, maxY) || 0 }
}

/**
 * Zoome d'un facteur autour d'un point (coordonnées relatives au centre de la scène) :
 * le point sous le doigt ou la souris reste immobile.
 */
export function zoomAt(z: Zoom, factor: number, px: number, py: number, box: ZoomBox): Zoom {
  const scale = clamp(z.scale * factor, MIN_SCALE, MAX_SCALE)
  const k = scale / z.scale
  return clampZoom({ scale, x: px - (px - z.x) * k, y: py - (py - z.y) * k }, box)
}

/** Déplace l'image (glisser à un doigt quand elle est agrandie). */
export function panBy(z: Zoom, dx: number, dy: number, box: ZoomBox): Zoom {
  return clampZoom({ ...z, x: z.x + dx, y: z.y + dy }, box)
}

/** Double appui : agrandit autour du point, ou revient à l'image entière si elle est déjà agrandie. */
export function toggleZoom(z: Zoom, px: number, py: number, box: ZoomBox): Zoom {
  if (z.scale > MIN_SCALE + 0.01) return IDENTITY
  return zoomAt(z, DOUBLE_TAP_SCALE / z.scale, px, py, box)
}
