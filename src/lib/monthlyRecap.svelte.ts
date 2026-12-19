import { Capacitor } from '@capacitor/core'
import {
  RECAP_NOTIFICATION_ID,
  monthlyRecap,
  nextRecapAt,
  recapMessage,
} from '../core/monthlyRecap'
import { tab } from './router.svelte'
import { library, ownerOf } from './store.svelte'

/**
 * Bilan mensuel (Android) : une notification locale le 1er du mois à 10 h, avec les chiffres du
 * mois écoulé pour les propriétaires affichés par défaut. Le texte est figé à la programmation :
 * il est recalculé à chaque changement de la bibliothèque, donc à jour de la dernière ouverture.
 * Réglage propre à l'appareil, activé par défaut (sans autorisation, rien n'est envoyé).
 */
const KEY = 'robliv.monthlyRecap'
const native = Capacitor.isNativePlatform()

export const monthly = $state({ enabled: localStorage.getItem(KEY) !== '0' })

export async function setMonthlyRecap(on: boolean): Promise<void> {
  monthly.enabled = on
  localStorage.setItem(KEY, on ? '1' : '0')
  if (!native) return
  const { LocalNotifications } = await import('@capacitor/local-notifications')
  if (on) await LocalNotifications.requestPermissions()
  lastKey = ''
  await reconcile()
}

let lastKey = ''
async function reconcile(): Promise<void> {
  const { LocalNotifications } = await import('@capacitor/local-notifications')
  if (!monthly.enabled) {
    await LocalNotifications.cancel({ notifications: [{ id: RECAP_NOTIFICATION_ID }] })
    return
  }
  if ((await LocalNotifications.checkPermissions()).display !== 'granted') return
  const at = nextRecapAt()
  const shown = new Set(library.defaultOwners)
  const { title, body } = recapMessage(
    monthlyRecap(
      library.allBooks.filter((b) => shown.has(ownerOf(b))),
      at,
    ),
  )
  const key = JSON.stringify([at, title, body])
  if (key === lastKey) return
  lastKey = key
  await LocalNotifications.cancel({ notifications: [{ id: RECAP_NOTIFICATION_ID }] })
  await LocalNotifications.schedule({
    notifications: [
      {
        id: RECAP_NOTIFICATION_ID,
        title,
        body,
        schedule: { at: new Date(at), allowWhileIdle: true },
        extra: { kind: 'recap' },
      },
    ],
  })
}

let timer: ReturnType<typeof setTimeout> | undefined
export function startMonthlyRecap(): void {
  if (!native) return
  $effect.root(() => {
    $effect(() => {
      // Dépendances : livres (ajouts, statuts) et propriétaires par défaut.
      void library.allBooks.map((b) => [b.addedAt, b.status, b.readAt, b.pages, b.ownerId])
      void [...library.defaultOwners]
      if (!library.ready || !monthly.enabled) return
      clearTimeout(timer)
      timer = setTimeout(
        () => void reconcile().catch((e) => console.warn('[robliv] bilan mensuel', e)),
        3000,
      )
    })
  })
  void import('@capacitor/local-notifications').then(({ LocalNotifications }) =>
    LocalNotifications.addListener('localNotificationActionPerformed', (a) => {
      if (a.notification.extra?.kind === 'recap') tab('/stats')
    }),
  )
}
