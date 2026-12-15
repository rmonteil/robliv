import { Capacitor } from '@capacitor/core'
import { planLoanReminders } from '../core/loans'
import { go } from './router.svelte'
import { library } from './store.svelte'

/**
 * Rappels de retour de prêt (Android) : une notification locale le jour prévu, à 10 h.
 * Les notifications programmées sont recalculées à chaque changement des prêts, sur chaque
 * appareil (un prêt saisi sur le web déclenche donc aussi le rappel sur le téléphone).
 */
const native = Capacitor.isNativePlatform()

/** Demande l'autorisation des notifications, au moment où l'utilisateur fixe une date de retour. */
export async function askReminderPermission(): Promise<void> {
  if (!native) return
  const { LocalNotifications } = await import('@capacitor/local-notifications')
  await LocalNotifications.requestPermissions()
}

let lastKey = ''
async function reconcile(): Promise<void> {
  const plan = planLoanReminders(library.allBooks)
  const key = JSON.stringify(plan)
  if (key === lastKey) return
  const { LocalNotifications } = await import('@capacitor/local-notifications')
  if ((await LocalNotifications.checkPermissions()).display !== 'granted') return
  lastKey = key
  const pending = (await LocalNotifications.getPending()).notifications.filter(
    (n) => n.extra?.kind === 'loan',
  )
  if (pending.length) {
    await LocalNotifications.cancel({ notifications: pending.map((n) => ({ id: n.id })) })
  }
  if (plan.length) {
    await LocalNotifications.schedule({
      notifications: plan.map((r) => ({
        id: r.id,
        title: r.title,
        body: r.body,
        schedule: { at: new Date(r.at), allowWhileIdle: true },
        extra: { kind: 'loan', bookId: r.bookId },
      })),
    })
  }
}

let timer: ReturnType<typeof setTimeout> | undefined
export function startLoanReminders(): void {
  if (!native) return
  $effect.root(() => {
    $effect(() => {
      // Dépendance : les prêts de tous les livres.
      void library.allBooks.map((b) => [b.title, b.loan?.to, b.loan?.due])
      if (!library.ready) return
      clearTimeout(timer)
      timer = setTimeout(
        () => void reconcile().catch((e) => console.warn('[robliv] rappels', e)),
        2000,
      )
    })
  })
  void import('@capacitor/local-notifications').then(({ LocalNotifications }) =>
    LocalNotifications.addListener('localNotificationActionPerformed', (a) => {
      const id = a.notification.extra?.bookId
      if (a.notification.extra?.kind === 'loan' && typeof id === 'string') go(`/livre/${id}`)
    }),
  )
}
