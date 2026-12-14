/** Snackbar M3 : un message court en bas d'écran, avec une action facultative. */
export type SnackbarMessage = {
  text: string
  action?: string
  onAction?: () => void
  /** Durée d'affichage en ms (4 s par défaut, 8 s avec une action). */
  duration?: number
}

export const snackbar = $state<{ current: (SnackbarMessage & { id: number }) | null }>({
  current: null,
})

let seq = 0
let timer: ReturnType<typeof setTimeout> | undefined

export function showSnackbar(message: SnackbarMessage | string): void {
  const m = typeof message === 'string' ? { text: message } : message
  const id = ++seq
  snackbar.current = { ...m, id }
  clearTimeout(timer)
  timer = setTimeout(() => dismissSnackbar(id), m.duration ?? (m.action ? 8000 : 4000))
}

export function dismissSnackbar(id?: number): void {
  if (id === undefined || snackbar.current?.id === id) snackbar.current = null
}
