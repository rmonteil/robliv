<script lang="ts">
  import { exportLibrary, importLibrary } from '../db/backup'
  import { importLibib } from '../db/libibImport'
  import { enrichPending } from '../lib/enrich'
  import { getTheme, setTheme, type Theme } from '../lib/theme'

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
      message = `Import terminé : ${r.books} livre(s) ajoutés ou mis à jour, ${r.keptLocal} déjà à jour.`
    } catch (err) {
      message = (err as Error).message
    }
    ;(e.currentTarget as HTMLInputElement).value = ''
  }
</script>

<section>
  <h2>Apparence</h2>
  <div class="segmented" role="radiogroup" aria-label="Thème">
    {#each THEMES as t (t.value)}
      <button
        role="radio"
        aria-checked={theme === t.value}
        class:on={theme === t.value}
        onclick={() => {
          theme = t.value
          setTheme(t.value)
        }}
      >
        {t.label}
      </button>
    {/each}
  </div>

  <h2>Synchronisation Google Drive</h2>
  {#if !sync.available}
    <p class="muted">La synchronisation n’est pas encore activée sur cette version de Robliv.</p>
  {:else if !sync.connected}
    <p class="muted">
      Retrouvez la même bibliothèque sur tous vos appareils. Robliv range un seul fichier dans un
      dossier caché de votre Drive et ne voit aucun de vos autres fichiers.
    </p>
    <button class="primary" onclick={connectDrive}>Se connecter avec Google</button>
  {:else}
    <p>
      <strong>{STATUS[sync.status] ?? ''}</strong>
      <span class="muted">
        · dernière synchro {ago(sync.lastSync)}{sync.pending
          ? ` · ${sync.pending} modification${sync.pending > 1 ? 's' : ''} en attente`
          : ''}
      </span>
    </p>
    {#if sync.error}<p class="error">{sync.error}</p>{/if}
    <div class="actions">
      <button
        class:primary={sync.status === 'needs-auth'}
        disabled={sync.status === 'syncing'}
        onclick={() => syncNow(true)}
      >
        {sync.status === 'needs-auth' ? 'Se reconnecter' : 'Synchroniser maintenant'}
      </button>
      {#if confirmDisconnect}
        <button
          onclick={async () => {
            confirmDisconnect = false
            await disconnectDrive()
          }}
        >
          Confirmer
        </button>
        <button onclick={() => (confirmDisconnect = false)}>Annuler</button>
      {:else}
        <button onclick={() => (confirmDisconnect = true)}>Se déconnecter</button>
      {/if}
    </div>
    {#if confirmDisconnect}
      <p class="muted">
        Les livres restent sur cet appareil et dans Drive ; seule la synchronisation s’arrête.
      </p>
    {/if}
  {/if}
  {#if !sync.connected && sync.error}<p class="error">{sync.error}</p>{/if}

  <h2>Sauvegarde</h2>
  <p class="muted">
    {library.books.length} livre{library.books.length > 1 ? 's' : ''} sur cet appareil. Exportez une copie
    de temps en temps si vous le souhaitez.
  </p>
  <div class="actions">
    <button onclick={doExport}>Exporter (JSON)</button>
    <label class="button">
      Importer…
      <input type="file" accept="application/json,.json" onchange={doImport} hidden />
    </label>
  </div>
  {#if message}<p>{message}</p>{/if}

  <h2>Importer depuis Libib</h2>
  <p class="muted">
    Dans Libib : Paramètres → Exporter, puis choisissez le fichier CSV. Les livres déjà présents
    sont ignorés et les séries sont rangées automatiquement.
  </p>
  <label class="button">
    Choisir l’export Libib (CSV)…
    <input type="file" accept=".csv,text/csv" onchange={doLibib} hidden />
  </label>
  {#if libibMessage}<p>{libibMessage}</p>{/if}

  <h2>À propos</h2>
  <p class="muted">
    Robliv · infos livres : BnF, Google Books, Open Library. Les données restent sur vos appareils
    et, si vous l’activez, dans votre Google Drive.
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
  .segmented {
    display: inline-flex;
    border: 1px solid color-mix(in srgb, var(--fg) 14%, transparent);
    border-radius: 999px;
    padding: 0.2rem;
    gap: 0.2rem;
  }
  .segmented button {
    border: none;
    border-radius: 999px;
    padding: 0.35rem 0.9rem;
    font-size: 0.9rem;
  }
  .segmented button.on {
    background: var(--accent);
    color: var(--bg);
  }
  .error {
    color: #c0392b;
    font-size: 0.9rem;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
</style>
