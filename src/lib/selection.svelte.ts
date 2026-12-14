/** Sélection multiple de livres (mode sélection M3 : appui long, puis appuis simples). */
export class Selection {
  ids = $state<string[]>([])

  get active(): boolean {
    return this.ids.length > 0
  }
  has(id: string): boolean {
    return this.ids.includes(id)
  }
  toggle(id: string): void {
    this.ids = this.has(id) ? this.ids.filter((x) => x !== id) : [...this.ids, id]
  }
  /** Tout sélectionner, ou tout désélectionner si tout l'est déjà. */
  toggleAll(all: string[]): void {
    this.ids = all.every((id) => this.has(id)) ? [] : [...all]
  }
  clear(): void {
    this.ids = []
  }
}
