<script lang="ts">
  import { toLibibCsv, toSpreadsheetCsv } from '../../core/exportFormats'
  import { exportLibrary, importLibrary } from '../../db/backup'
  import { importLibib } from '../../db/libibImport'
  import { enrichPending } from '../../lib/enrich'
  import { saveTextFile } from '../../lib/saveFile'
  import { showSnackbar } from '../../lib/snackbar.svelte'
  import { library } from '../../lib/store.svelte'
  import Dialog from '../Dialog.svelte'
  import Icon from '../Icon.svelte'
  import type { IconName } from '../icons'

  let exportDialog = $state(false)
  type ExportFormat = 'libib' | 'sheet' | 'json'
  const EXPORTS: { id: ExportFormat; title: string; detail: string; icon: IconName }[] = [
    {
      id: 'sheet',
      title: 'Tableur (CSV)',
      detail: 'Excel, LibreOffice, Google Sheets',
      icon: 'table',
    },
    { id: 'libib', title: 'Libib (CSV)', detail: 'Réimportable dans Libib', icon: 'file' },
    {
      id: 'json',
      title: 'Sauvegarde Robliv (JSON)',
      detail: 'Tout, réimportable ici',
      icon: 'download',
    },
  ]
  async function doExport(format: ExportFormat) {
    exportDialog = false
    const day = new Date().toISOString().slice(0, 10)
    const books = library.allBooks
    const ctx = { series: library.series, owners: library.owners }
    try {
      const saved =
        format === 'json'
          ? await saveTextFile(
              `robliv-${day}.json`,
              JSON.stringify(await exportLibrary()),
              'application/json',
            )
          : format === 'libib'
            ? await saveTextFile(`robliv-libib-${day}.csv`, toLibibCsv(books, ctx), 'text/csv')
            : await saveTextFile(`robliv-${day}.csv`, toSpreadsheetCsv(books, ctx), 'text/csv')
      if (saved)
        showSnackbar(
          `${books.length} livre${books.length > 1 ? 's' : ''} exporté${books.length > 1 ? 's' : ''}`,
        )
    } catch (e) {
      showSnackbar(`Export impossible : ${(e as Error)?.message ?? e}`)
    }
  }

  let libibMessage = $state('')
  async function doLibib(e: Event) {
    const input = e.currentTarget as HTMLInputElement
    const file = input.files?.[0]
    if (!file) return
    libibMessage = 'Import en cours…'
    try {
      const r = await importLibib(await file.text())
      libibMessage = `${r.added} livre(s) importé(s)${r.duplicates ? `, ${r.duplicates} déjà présent(s)` : ''}${r.toFetch ? `, ${r.toFetch} à compléter en ligne` : ''}.`
      if (r.toFetch) void enrichPending()
    } catch (err) {
      libibMessage = (err as Error).message
    }
    input.value = ''
  }

  async function doImport(e: Event) {
    // currentTarget n'existe plus après un await : on garde le champ.
    const input = e.currentTarget as HTMLInputElement
    const file = input.files?.[0]
    if (!file) return
    try {
      const r = await importLibrary(await file.text())
      showSnackbar(
        `Import terminé : ${r.books} livre(s) ajoutés ou mis à jour, ${r.keptLocal} déjà à jour`,
      )
    } catch (err) {
      showSnackbar((err as Error).message)
    }
    input.value = ''
  }
</script>

<h2 class="section-title">Sauvegarde</h2>
<div class="settings-block">
  <p class="supporting-text">
    {library.allBooks.length} livre{library.allBooks.length > 1 ? 's' : ''} sur cet appareil. Exportez
    une copie de temps en temps si vous le souhaitez.
  </p>
  <div class="settings-actions">
    <button onclick={() => (exportDialog = true)}>
      <Icon name="download" size={18} />Exporter…
    </button>
    <label class="button">
      <Icon name="upload" size={18} />Importer…
      <input type="file" accept="application/json,.json" onchange={doImport} hidden />
    </label>
  </div>
</div>

<h2 class="section-title">Importer depuis Libib</h2>
<div class="settings-block">
  <p class="supporting-text">
    Dans Libib : Paramètres → Exporter, puis choisissez le fichier CSV. Les livres déjà présents
    sont ignorés et les séries sont rangées automatiquement.
  </p>
  <label class="button">
    <Icon name="file" size={18} />Choisir l’export Libib (CSV)…
    <input type="file" accept=".csv,text/csv" onchange={doLibib} hidden />
  </label>
  {#if libibMessage}<p class="supporting-text">{libibMessage}</p>{/if}
</div>

<Dialog bind:open={exportDialog} title="Exporter la bibliothèque">
  <ul class="list export-list">
    {#each EXPORTS as f (f.id)}
      <li>
        <button class="list-item ripple" onclick={() => doExport(f.id)}>
          <Icon name={f.icon} />
          <span class="text">
            <span class="headline">{f.title}</span>
            <span class="supporting">{f.detail}</span>
          </span>
        </button>
      </li>
    {/each}
  </ul>
  {#snippet actions()}
    <button class="text" onclick={() => (exportDialog = false)}>Annuler</button>
  {/snippet}
</Dialog>

<style>
  .export-list {
    margin: 0 -24px;
  }
  .export-list .list-item {
    padding-inline: 24px;
  }
</style>
