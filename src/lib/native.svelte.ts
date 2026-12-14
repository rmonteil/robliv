import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core'
import { untrack } from 'svelte'
import { back, canGoBack, route } from './router.svelte'

/**
 * Intégration Android : bouton/geste retour et couleur des icônes des barres système.
 *
 * Retour : on ne capte le geste que s'il y a quelque chose à fermer (fenêtre, menu) ou un écran
 * où revenir. Sur la Bibliothèque, Android le gère lui-même : animation « retour à l'accueil »
 * (predictive back) et sortie de l'app, comme une app native.
 */
const native = Capacitor.isNativePlatform()

/** Pile des éléments temporaires (dialogues, menus, feuilles) que le retour doit fermer d'abord. */
const dismissers = $state<(() => void)[]>([])

/** Enregistre un élément temporaire fermable par le retour ; renvoie la fonction de désinscription. */
export function onBack(close: () => void): () => void {
  // untrack : appelé depuis des $effect, qui ne doivent pas dépendre de cette pile.
  untrack(() => dismissers.push(close))
  return () =>
    untrack(() => {
      const i = dismissers.lastIndexOf(close)
      if (i >= 0) dismissers.splice(i, 1)
    })
}

/** À appeler par le bouton retour de la barre d'application et par le geste système. */
export function handleBack(): void {
  const close = dismissers.at(-1)
  if (close) close()
  else back()
}

export async function startNative(): Promise<void> {
  if (!native) return
  const { App } = await import('@capacitor/app')
  await App.addListener('backButton', handleBack)
  $effect.root(() => {
    $effect(() => {
      void route.path
      const enabled = dismissers.length > 0 || canGoBack()
      void App.toggleBackButtonHandler({ enabled })
    })
  })
}

/** Icônes claires sur fond sombre, et inversement, en suivant le thème choisi dans l'app. */
export function setSystemBarsDark(dark: boolean): void {
  if (!native) return
  void SystemBars.setStyle({ style: dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light })
}
