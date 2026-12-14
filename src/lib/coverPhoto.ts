/** Taille maximale d'une couverture photographiée : assez pour la fiche, légère pour la synchro. */
const MAX_W = 360
const MAX_H = 540
const QUALITY = 0.72

/**
 * Ouvre l'appareil photo (Android : appli Appareil photo ; web mobile : caméra ;
 * ordinateur : choix d'un fichier). Renvoie null si l'utilisateur annule.
 */
export function pickPhoto(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'image/*'
    input.setAttribute('capture', 'environment')
    input.style.display = 'none'
    const done = (file: File | null) => {
      input.remove()
      resolve(file)
    }
    input.addEventListener('change', () => done(input.files?.[0] ?? null), { once: true })
    input.addEventListener('cancel', () => done(null), { once: true })
    document.body.appendChild(input)
    input.click()
  })
}

/** Réduit la photo (orientation EXIF respectée) et la renvoie en data URL JPEG. */
export async function photoToCover(file: Blob): Promise<string> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const scale = Math.min(1, MAX_W / bitmap.width, MAX_H / bitmap.height)
  const w = Math.round(bitmap.width * scale)
  const h = Math.round(bitmap.height * scale)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, w, h)
  bitmap.close()
  return canvas.toDataURL('image/jpeg', QUALITY)
}

/** Photo de couverture complète : prise de vue puis réduction. null si annulé. */
export async function takeCoverPhoto(): Promise<string | null> {
  const file = await pickPhoto()
  return file ? photoToCover(file) : null
}
