import { flushSync, tick } from 'svelte'

/**
 * Routeur par hash, avec une pile de navigation à la manière d'Android :
 * - go(path) ouvre un écran enfant (empilé) ;
 * - tab(path) change d'onglet principal (sans empiler : le retour ramène à la Bibliothèque) ;
 * - back() remonte d'un écran, ou revient à la racine si l'historique est vide.
 * La position de défilement de chaque écran est restaurée au retour,
 * et le changement d'écran est animé (View Transitions) quand le navigateur le permet.
 */
const read = () => location.hash.replace(/^#/, '') || '/'

/** Onglets principaux (barre de navigation). */
export const TOP_LEVEL = ['/', '/series', '/stats', '/reglages']

export const route = $state({ path: read() })

/** synthetic : écran ajouté sous un lien profond, absent de l'historique du navigateur. */
type Entry = { path: string; scroll: number; synthetic?: boolean }
const stack: Entry[] = [{ path: route.path, scroll: 0 }]
if (route.path !== '/') stack.unshift({ path: '/', scroll: 0, synthetic: true })

/** Nombre d'écrans réellement présents dans l'historique du navigateur, au-dessus du premier. */
const realDepth = () => stack.length - 1 - (stack[0].synthetic ? 1 : 0)

let pendingReplace = false

/** Écran précédent dans la pile (la liste d'où l'on a ouvert une fiche, par exemple). */
export function previousPath(): string | undefined {
  return stack.at(-2)?.path
}

/** Vrai s'il existe un écran où revenir dans l'app (sinon, le retour quitte l'app). */
export function canGoBack(): boolean {
  return stack.length > 1 || route.path !== '/'
}

export function go(path: string): void {
  if (path === route.path) return
  location.hash = path
}

/** Change d'onglet principal : remplace l'écran au lieu d'empiler. */
export function tab(path: string): void {
  if (path === route.path) {
    scrollTo({ top: 0, behavior: 'smooth' })
    return
  }
  if (path === '/' && realDepth() > 0 && stack[0].path === '/' && !stack[0].synthetic) {
    // Retour à la Bibliothèque : on dépile tout.
    history.go(-realDepth())
    return
  }
  replace(path)
}

/** Remplace l'écran courant (pas d'entrée d'historique). */
export function replace(path: string): void {
  pendingReplace = true
  location.replace(`#${path}`)
}

export function back(): void {
  if (realDepth() > 0) history.back()
  else if (stack.length > 1) replace(stack[stack.length - 2].path)
  else if (route.path !== '/') replace('/')
}

addEventListener('scroll', () => (stack[stack.length - 1].scroll = scrollY), { passive: true })

addEventListener('hashchange', () => {
  const path = read()
  let direction: 'forward' | 'back' | 'tab'
  let restore = 0
  const target = stack.findLastIndex((e, i) => e.path === path && i < stack.length - 1)
  if (pendingReplace) {
    pendingReplace = false
    const top = TOP_LEVEL.includes(path) && TOP_LEVEL.includes(route.path)
    if (stack.length > 1 && stack[stack.length - 2].path === path) {
      stack.pop()
      restore = stack[stack.length - 1].scroll
      direction = top ? 'tab' : 'back'
    } else {
      stack[stack.length - 1] = { path, scroll: 0 }
      direction = top ? 'tab' : 'forward'
    }
  } else if (target >= 0) {
    direction = 'back'
    stack.length = target + 1
    restore = stack[target].scroll
  } else {
    direction = 'forward'
    stack.push({ path, scroll: 0 })
  }
  show(path, direction, restore)
})

function show(path: string, direction: 'forward' | 'back' | 'tab', scroll: number): void {
  const update = () => {
    route.path = path
    flushSync()
    scrollTo(0, scroll)
  }
  const animate =
    'startViewTransition' in document &&
    !matchMedia('(prefers-reduced-motion: reduce)').matches &&
    // La caméra native est derrière la WebView : pas d'animation vers ou depuis le scanner.
    path !== '/scanner' &&
    route.path !== '/scanner' &&
    // Liste et fiche côte à côte : la liste reste en place, seule la fiche change.
    !document.documentElement.classList.contains('two-pane')
  if (!animate) {
    update()
    // Le contenu peut arriver après coup (bibliothèque en cours de chargement).
    if (scroll) void tick().then(() => scrollTo(0, scroll))
    return
  }
  document.documentElement.dataset.nav = direction
  const t = document.startViewTransition(update)
  void t.finished.finally(() => delete document.documentElement.dataset.nav)
}
