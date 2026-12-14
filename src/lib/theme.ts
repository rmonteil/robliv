import { setSystemBarsDark } from './native.svelte'

export type Theme = 'light' | 'dark' | 'system'

const KEY = 'robliv.theme'

export function getTheme(): Theme {
  const t = localStorage.getItem(KEY)
  return t === 'light' || t === 'dark' ? t : 'system'
}

/** Applique le thème : attribut data-theme sur <html>, couleur et icônes des barres système. */
export function applyTheme(theme: Theme): void {
  const root = document.documentElement
  if (theme === 'system') root.removeAttribute('data-theme')
  else root.dataset.theme = theme
  const dark =
    theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', dark ? '#111318' : '#f9f9ff')
  setSystemBarsDark(dark)
}

export function setTheme(theme: Theme): void {
  if (theme === 'system') localStorage.removeItem(KEY)
  else localStorage.setItem(KEY, theme)
  applyTheme(theme)
}

matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applyTheme(getTheme()))
