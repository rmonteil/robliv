<script lang="ts">
  import { exportLibrary, importLibrary } from '../db/backup'
  import { importLibib } from '../db/libibImport'
  import { enrichPending } from '../lib/enrich'
  import { tick } from '../lib/haptics'
  import { showSnackbar } from '../lib/snackbar.svelte'
  import { getTheme, setTheme, type Theme } from '../lib/theme'
  import Dialog from './Dialog.svelte'
  import Icon from './Icon.svelte'
  import TopAppBar from './TopAppBar.svelte'

  let theme = $state<Theme>(getTheme())
  const THEMES: { value: Theme; label: string }[] = [
    { value: 'light', label: 'Clair' },
    { value: 'dark', label: 'Sombre' },
    { value: 'system', label: 'Appareil' },
  ]
  import { library } from '../lib/store.svelte'
  import { connectDrive, disconnectDrive, sync, syncNow } from '../lib/sync.svelte'

  let confirmDisconnect = $state(false)
  const STATUS: Record<string, string> = {
    idle: 'À jour',
    syncing: 'Synchronisation…',
    offline: 'Hors ligne : reprise automatique au retour du réseau',
    'needs-auth': 'Session Google expirée',
    error: 'Échec de la dernière synchronisation',
  }
  function ago(t: number): string {
    if (!t) return 'jamais'
    const min = Math.round((Date.now() - t) / 60000)
    if (min < 1) return 'à l’instant'
    if (min < 60) return `il y a ${min} min`
    return new Date(t).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })
  }

  async function doExport() {
    const data = await exportLibrary()
    const blob = new Blob([JSON.stringify(data)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `robliv-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(a.href)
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
    const file = (e.currentTarget as HTMLInputElement).files?.[0]
    if (!file) return
    try {
      const r = await importLibrary(await file.text())
      showSnackbar(
        `Import terminé : ${r.books} livre(s) ajoutés ou mis à jour, ${r.keptLocal} déjà à jour`,
      )
    } catch (err) {
      showSnackbar((err as Error).message)
    }
    ;(e.currentTarget as HTMLInputElement).value = ''
  }
</script>

<TopAppBar title="Réglages" />

<section>
  <h2 class="section-title">Apparence</h2>
  <div class="block">
    <div class="segmented" role="radiogroup" aria-label="Thème">
      {#each THEMES as t (t.value)}
        <button
          role="radio"
          aria-checked={theme === t.value}
          class:on={theme === t.value}
          onclick={() => {
            tick()
            theme = t.value
            setTheme(t.value)
          }}
        >
          {#if theme === t.value}<Icon name="check" size={18} />{/if}
          {t.label}
        </button>
      {/each}
    </div>
  </div>

  <h2 class="section-title">Synchronisation Google Drive</h2>
  <div class="block">
    {#if !sync.available}
      <p class="supporting-text">
        La synchronisation n’est pas encore activée sur cette version de Robliv.
      </p>
    {:else if !sync.connected}
      <p class="supporting-text">
        Retrouvez la même bibliothèque sur tous vos appareils. Robliv range un seul fichier dans un
        dossier caché de votre Drive et ne voit aucun de vos autres fichiers.
      </p>
      <button class="primary" onclick={connectDrive}>Se connecter avec Google</button>
    {:else}
      <p class="status">
        <span class="headline">{STATUS[sync.status] ?? ''}</span>
        <span class="supporting-text">
          Dernière synchro {ago(sync.lastSync)}{sync.pending
            ? ` · ${sync.pending} modification${sync.pending > 1 ? 's' : ''} en attente`
            : ''}
        </span>
      </p>
      {#if sync.error}<p class="error-text">{sync.error}</p>{/if}
      <div class="actions">
        <button
          class={sync.status === 'needs-auth' ? 'primary' : 'tonal'}
          disabled={sync.status === 'syncing'}
          onclick={() => syncNow(true)}
        >
          <Icon name="sync" size={18} />
          {sync.status === 'needs-auth' ? 'Se reconnecter' : 'Synchroniser maintenant'}
        </button>
        <button class="text" onclick={() => (confirmDisconnect = true)}>Se déconnecter</button>
      </div>
    {/if}
    {#if !sync.connected && sync.error}<p class="error-text">{sync.error}</p>{/if}
  </div>

  <h2 class="section-title">Sauvegarde</h2>
  <div class="block">
    <p class="supporting-text">
      {library.books.length} livre{library.books.length > 1 ? 's' : ''} sur cet appareil. Exportez une
      copie de temps en temps si vous le souhaitez.
    </p>
    <div class="actions">
      <button onclick={doExport}><Icon name="download" size={18} />Exporter (JSON)</button>
      <label class="button">
        <Icon name="upload" size={18} />Importer…
        <input type="file" accept="application/json,.json" onchange={doImport} hidden />
      </label>
    </div>
  </div>

  <h2 class="section-title">Importer depuis Libib</h2>
  <div class="block">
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

  <h2 class="section-title">À propos</h2>
  <div class="block">
    <p class="supporting-text">
      Robliv · infos livres : BnF, Google Books, Open Library. Les données restent sur vos appareils
      et, si vous l’activez, dans votre Google Drive.
    </p>
    <p class="supporting-text">
      <a href="https://robliv.robinmonteil.fr/privacy.html" target="_blank" rel="noopener">
        Politique de confidentialité
      </a>
      ·
      <a href="https://robliv.robinmonteil.fr/terms.html" target="_blank" rel="noopener">
        Conditions d’utilisation
      </a>
    </p>
  </div>
</section>

<Dialog bind:open={confirmDisconnect} title="Se déconnecter de Google Drive ?">
  Les livres restent sur cet appareil et dans Drive ; seule la synchronisation s’arrête.
  {#snippet actions()}
    <button onclick={() => (confirmDisconnect = false)}>Annuler</button>
    <button
      onclick={async () => {
        confirmDisconnect = false
        await disconnectDrive()
      }}
    >
      Se déconnecter
    </button>
  {/snippet}
</Dialog>

<style>
  .block {
    padding: 0 var(--gutter) 8px;
    display: grid;
    gap: 12px;
    justify-items: start;
  }
  .block p {
    margin: 0;
  }
  .segmented {
    max-width: 28rem;
  }
  .status {
    display: grid;
    gap: 2px;
  }
  .headline {
    font: var(--md-body-large);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  h2 + .block {
    margin-bottom: 8px;
  }
</style>
