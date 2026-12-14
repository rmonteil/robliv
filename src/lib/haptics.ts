import { Capacitor } from '@capacitor/core'
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics'

/**
 * Retours haptiques à la manière d'Android (vibrations courtes et nettes).
 * Sur le web, repli sur navigator.vibrate quand il existe.
 */
const native = Capacitor.isNativePlatform()

/** Appui confirmé : choix d'un statut, d'une note, bascule. */
export function tick(): void {
  if (native) void Haptics.impact({ style: ImpactStyle.Light })
  else navigator.vibrate?.(10)
}

/** Réussite : livre ajouté. */
export function success(): void {
  if (native) void Haptics.notification({ type: NotificationType.Success })
  else navigator.vibrate?.(40)
}

/** Avertissement : doublon, action refusée. */
export function warning(): void {
  if (native) void Haptics.notification({ type: NotificationType.Warning })
  else navigator.vibrate?.([30, 60, 30])
}
