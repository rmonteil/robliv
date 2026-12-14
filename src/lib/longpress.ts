import type { Action } from 'svelte/action'

/**
 * Appui long (500 ms, doigt immobile) ou clic droit : appelle `onlong`, et neutralise le clic
 * qui suit pour ne pas ouvrir le lien. Sert à entrer en mode sélection.
 */
export const longpress: Action<HTMLElement, () => void> = (node, onlong) => {
  let handler = onlong
  let timer: ReturnType<typeof setTimeout> | undefined
  let start = { x: 0, y: 0 }
  let fired = 0

  const fire = () => {
    fired = Date.now()
    handler?.()
  }
  const cancel = () => clearTimeout(timer)
  const down = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    start = { x: e.clientX, y: e.clientY }
    cancel()
    timer = setTimeout(fire, 500)
  }
  const move = (e: PointerEvent) => {
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10) cancel()
  }
  const click = (e: MouseEvent) => {
    if (Date.now() - fired < 800) {
      e.preventDefault()
      e.stopImmediatePropagation()
    }
  }
  const context = (e: MouseEvent) => {
    e.preventDefault()
    // Sur Android, l'appui long déclenche aussi contextmenu : une seule action.
    if (Date.now() - fired > 800) fire()
  }

  node.addEventListener('pointerdown', down)
  node.addEventListener('pointermove', move)
  node.addEventListener('pointerup', cancel)
  node.addEventListener('pointercancel', cancel)
  node.addEventListener('pointerleave', cancel)
  node.addEventListener('click', click, true)
  node.addEventListener('contextmenu', context)
  return {
    update(next) {
      handler = next
    },
    destroy() {
      cancel()
      node.removeEventListener('pointerdown', down)
      node.removeEventListener('pointermove', move)
      node.removeEventListener('pointerup', cancel)
      node.removeEventListener('pointercancel', cancel)
      node.removeEventListener('pointerleave', cancel)
      node.removeEventListener('click', click, true)
      node.removeEventListener('contextmenu', context)
    },
  }
}
