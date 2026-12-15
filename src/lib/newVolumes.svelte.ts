import { Capacitor } from '@capacitor/core'
import { applyVolumeCheck, dueForCheck, ownedMax } from '../core/newVolumes'
import type { NewVolume, Series } from '../core/types'
import { db } from '../db/db'
import { updateSeries } from '../db/series'
import { findSetId, patientFetchXml, recentVolumes, type FetchXml } from '../sources/bnfSeries'
import { go } from './router.svelte'
import { library } from './store.svelte'

/**
 * Alerte « nouveau tome » (désactivée par défaut, réglage propre à l'appareil).
 * Une série à la fois, au plus une fois par semaine chacune, quand l'app est ouverte :
 * la BnF est lente (5 à 7 s par requête) et coupe souvent.
 */
const KEY = 'robliv.newVolumes'
const native = Capacitor.isNativePlatform()

export const volumeCheck = $state({
  enabled: localStorage.getItem(KEY) === '1',
  running: false,
  done: 0,
  total: 0,
  /** Résultat de la dernière vérification lancée à la main. */
  message: '',
})

export async function setNewVolumeAlerts(on: boolean): Promise<void> {
  volumeCheck.enabled = on
  localStorage.setItem(KEY, on ? '1' : '0')
  if (on && native) {
    const { LocalNotifications } = await import('@capacitor/local-notifications')
    await LocalNotifications.requestPermissions()
  }
  if (on) void runChecks()
}

async function checkSeries(s: Series, fetchXml: FetchXml): Promise<NewVolume[]> {
  const books = library.allBooks.filter((b) => b.seriesId === s.id)
  let setId = s.bnfSetId
  if (!setId) {
    const isbns = books
      .filter((b) => b.isbn13)
      .sort((a, b) => (b.seriesNumber ?? 0) - (a.seriesNumber ?? 0))
      .map((b) => b.isbn13!)
    setId = (await findSetId(isbns, fetchXml)) ?? ''
  }
  if (!setId) {
    await updateSeries(s.id, { bnfSetId: '', volumesCheckedAt: Date.now() })
    return []
  }
  const found = await recentVolumes(setId, fetchXml)
  // Relire la série : elle a pu changer pendant la requête (synchro, renommage).
  const current = (await db.series.get(s.id)) ?? s
  const { changes, fresh } = applyVolumeCheck(current, found, ownedMax(books, s.id))
  await updateSeries(s.id, { ...changes, bnfSetId: setId })
  return fresh
}

async function notify(s: Series, fresh: NewVolume[]): Promise<void> {
  if (!native || !fresh.length) return
  const { LocalNotifications } = await import('@capacitor/local-notifications')
  if ((await LocalNotifications.checkPermissions()).display !== 'granted') return
  const v = fresh[fresh.length - 1]
  await LocalNotifications.schedule({
    notifications: [
      {
        id: 900_000_000 + (Date.now() % 100_000_000),
        title:
          fresh.length > 1
            ? `${s.name} : ${fresh.length} nouveaux tomes`
            : `Nouveau tome : ${s.name} ${v.number}`,
        body: v.title && fresh.length === 1 ? v.title : 'Paru selon la BnF',
        extra: { kind: 'series', seriesId: s.id },
      },
    ],
  })
}

/**
 * Vérifie les séries dues (ou toutes, ou une seule avec `only`).
 * Renvoie le nombre de nouveaux tomes trouvés.
 */
export async function runChecks(
  opts: { force?: boolean; only?: string; fetchXml?: FetchXml } = {},
): Promise<number> {
  if (volumeCheck.running || !navigator.onLine) return 0
  const books = library.allBooks
  const todo = library.series.filter(
    (s) =>
      (!opts.only || s.id === opts.only) &&
      (opts.force ? dueForCheck(s, books, Infinity) : dueForCheck(s, books)),
  )
  if (!todo.length) return 0
  volumeCheck.running = true
  volumeCheck.done = 0
  volumeCheck.total = todo.length
  let count = 0
  try {
    for (const s of todo) {
      if (!navigator.onLine) break
      try {
        const fresh = await checkSeries(s, opts.fetchXml ?? patientFetchXml)
        count += fresh.length
        await notify(s, fresh)
      } catch (e) {
        console.warn('[robliv] nouveaux tomes', s.name, e)
      }
      volumeCheck.done++
    }
  } finally {
    volumeCheck.running = false
  }
  return count
}

/** Au démarrage (après un délai) et au retour dans l'app, si l'alerte est activée. */
export function startNewVolumeChecks(): void {
  const later = () => {
    if (volumeCheck.enabled) setTimeout(() => void runChecks(), 15_000)
  }
  later()
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') later()
  })
  if (native) {
    void import('@capacitor/local-notifications').then(({ LocalNotifications }) =>
      LocalNotifications.addListener('localNotificationActionPerformed', (a) => {
        const id = a.notification.extra?.seriesId
        if (a.notification.extra?.kind === 'series' && typeof id === 'string') go(`/serie/${id}`)
      }),
    )
  }
}
