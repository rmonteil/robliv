/** Fusion « dernier modifié gagne » par enregistrement, utilisée par l'import et la sync. */
export interface Versioned {
  id: string
  updatedAt: number
}

export interface MergeOutcome<T> {
  /** Enregistrements distants à écrire localement (nouveaux ou plus récents). */
  toApply: T[]
  /** Nombre d'enregistrements locaux plus récents ou identiques, conservés. */
  keptLocal: number
}

export function mergeRecords<T extends Versioned>(local: T[], incoming: T[]): MergeOutcome<T> {
  const byId = new Map(local.map((r) => [r.id, r]))
  const toApply: T[] = []
  let keptLocal = 0
  for (const r of incoming) {
    const mine = byId.get(r.id)
    if (!mine || r.updatedAt > mine.updatedAt) toApply.push(r)
    else keptLocal++
  }
  return { toApply, keptLocal }
}
