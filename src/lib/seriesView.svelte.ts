const KEY = 'robliv.showMissing'

/** Réglage (par appareil) : tomes manquants affichés par défaut dans une série. Caché sauf choix contraire. */
export function getShowMissingDefault(): boolean {
  return localStorage.getItem(KEY) === '1'
}

/**
 * État de la fiche série, gardé le temps de la session : le bouton de la barre d'app
 * affiche ou cache les tomes manquants ; il repart du réglage à chaque lancement.
 */
export const seriesView = $state({ showMissing: getShowMissingDefault() })

export function setShowMissingDefault(show: boolean) {
  if (show) localStorage.setItem(KEY, '1')
  else localStorage.removeItem(KEY)
  seriesView.showMissing = show
}
