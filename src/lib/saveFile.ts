import { Capacitor } from '@capacitor/core'

/**
 * Enregistre un fichier texte produit par l'app.
 * - Android : un `<a download>` ne fait rien dans la WebView ; on écrit le fichier dans le cache
 *   puis on ouvre la feuille de partage (Drive, Gmail, Fichiers…), comme une app native.
 * - Web : téléchargement classique.
 * Renvoie false si l'utilisateur a fermé la feuille de partage sans choisir.
 */
export async function saveTextFile(name: string, text: string, mime: string): Promise<boolean> {
  if (Capacitor.isNativePlatform()) {
    const [{ Filesystem, Directory, Encoding }, { Share }] = await Promise.all([
      import('@capacitor/filesystem'),
      import('@capacitor/share'),
    ])
    const { uri } = await Filesystem.writeFile({
      path: `exports/${name}`,
      data: text,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
      recursive: true,
    })
    try {
      await Share.share({ title: name, files: [uri] })
      return true
    } catch (e) {
      // Fermeture de la feuille sans choix : pas une erreur.
      if (/cancel/i.test(String((e as Error)?.message ?? e))) return false
      throw e
    }
  }
  const url = URL.createObjectURL(new Blob([text], { type: mime }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return true
}
