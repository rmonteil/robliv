import { fold } from './search'

/** Un réglage cherchable : son libellé, le groupe (sous-menu) qui le contient, des mots-clés. */
export interface SettingEntry {
  group: string
  label: string
  keywords?: string[]
}

/**
 * Recherche dans les réglages, insensible aux accents et à la casse : chaque mot de la requête
 * doit apparaître dans le libellé, le titre du groupe ou les mots-clés. Les réglages dont le
 * libellé commence par la requête passent en premier.
 */
export function searchSettings<T extends SettingEntry>(
  entries: T[],
  query: string,
  groupTitle: (id: string) => string = (id) => id,
): T[] {
  const words = fold(query).split(/\s+/).filter(Boolean)
  if (!words.length) return []
  const scored: { e: T; score: number }[] = []
  for (const e of entries) {
    const label = fold(e.label)
    const hay = [label, fold(groupTitle(e.group)), ...(e.keywords ?? []).map(fold)].join(' ')
    if (!words.every((w) => hay.includes(w))) continue
    const score = label.startsWith(words[0]) ? 0 : words.every((w) => label.includes(w)) ? 1 : 2
    scored.push({ e, score })
  }
  return scored.sort((a, b) => a.score - b.score).map((s) => s.e)
}
