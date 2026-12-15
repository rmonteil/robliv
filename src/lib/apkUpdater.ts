import { registerPlugin, type PluginListenerHandle } from '@capacitor/core'

/** Plugin natif local (android/…/ApkUpdaterPlugin.java). */
interface ApkUpdaterPlugin {
  downloadAndInstall(options: { url: string }): Promise<void>
  addListener(
    event: 'progress',
    cb: (p: { percent: number }) => void,
  ): Promise<PluginListenerHandle>
}

const ApkUpdater = registerPlugin<ApkUpdaterPlugin>('ApkUpdater')

/** Télécharge l'APK et ouvre l'installateur Android ; `onProgress` reçoit 0 à 100. */
export async function installUpdate(url: string, onProgress: (percent: number) => void) {
  const sub = await ApkUpdater.addListener('progress', (p) => onProgress(p.percent))
  try {
    await ApkUpdater.downloadAndInstall({ url })
  } finally {
    await sub.remove()
  }
}
