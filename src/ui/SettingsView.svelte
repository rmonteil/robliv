<script lang="ts">
  import { exportLibrary, importLibrary } from '../db/backup'
  import { library } from '../lib/store.svelte'

  let message = $state('')

  async function doExport() {
    const data = await exportLibrary()
    const blob = new Blob([JSON.stringify(data)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `robliv-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  async function doImport(e: Event) {
    const file = (e.currentTarget as HTMLInputElement).files?.[0]
    if (!file) return
    try {
      const r = await importLibrary(await file.text())
      message = `Import terminé : ${r.books} livre(s) ajoutés ou mis à jour, ${r.keptLocal} déjà à jour.`
    } catch (err) {
      message = (err as Error).message
    }
    ;(e.currentTarget as HTMLInputElement).value = ''
  }
</script>

<section>
  <h2>Sauvegarde</h2>
  <p class="muted">
    {library.books.length} livre{library.books.length > 1 ? 's' : ''} sur cet appareil. La synchronisation
    Google Drive arrive bientôt ; en attendant, exportez votre bibliothèque de temps en temps.
  </p>
  <div class="actions">
    <button onclick={doExport}>Exporter (JSON)</button>
    <label class="button">
      Importer…
      <input type="file" accept="application/json,.json" onchange={doImport} hidden />
    </label>
  </div>
  {#if message}<p>{message}</p>{/if}

  <h2>À propos</h2>
  <p class="muted">
    Robliv · infos livres : BnF, Google Books, Open Library. Les données restent sur votre appareil.
  </p>
</section>

<style>
  h2 {
    font-size: 1.05rem;
    margin: 1.5rem 0 0.3rem;
  }
  .muted {
    color: var(--muted);
    font-size: 0.9rem;
  }
  .actions {
    display: flex;
    gap: 0.5rem;
  }
</style>
