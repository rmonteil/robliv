<script lang="ts">
  import { exportLibrary, importLibrary } from '../db/backup'
  import { importLibib } from '../db/libibImport'
  import { enrichPending } from '../lib/enrich'
  import { tick } from '../lib/haptics'
  import { showSnackbar } from '../lib/snackbar.svelte'
  import { getTheme, setTheme, type Theme } from '../lib/theme'
  import Dialog from './Dialog.svelte'
  import Icon from './Icon.svelte'
  import type { IconName } from './icons'
  import { saveTextFile } from '../lib/saveFile'
  import { toLibibCsv, toSpreadsheetCsv } from '../core/exportFormats'
  import TopAppBar from './TopAppBar.svelte'
  import { Capacitor } from '@capacitor/core'
  import { runChecks, setNewVolumeAlerts, volumeCheck } from '../lib/newVolumes.svelte'

  const native = Capacitor.isNativePlatform()
  async function checkAllNow() {
    showSnackbar('Vérification des séries auprès de la BnF : cela peut prendre quelques minutes')
    const n = await runChecks({ force: true })
    showSnackbar(
      n
        ? `${n} nouveau${n > 1 ? 'x' : ''} tome${n > 1 ? 's' : ''} : voir l’onglet Séries`
        : 'Vérification terminée : voir l’onglet Séries',
    )
  }

  let theme = $state<Theme>(getTheme())
  const THEMES: { value: Theme; label: string }[] = [
    { value: 'light', label: 'Clair' },
    { value: 'dark', label: 'Sombre' },
    { value: 'system', label: 'Appareil' },
  ]
  import { library, ownerOf, setVisibleOwners } from '../lib/store.svelte'
  import { addOwner, deleteOwner, renameOwner } from '../db/owners'
  import { restoreBooks, updateBooks } from '../db/books'
  import { locationsOf, sameLocation } from '../core/locations'
  import { ME_ID, type Owner } from '../core/types'

  // Lieux (« Où ») : renommer ou retirer un lieu sur tous ses livres.
  const places = $derived(locationsOf(library.allBooks))
  let placeEditing = $state<string | null>(null)
  let placeInput = $state('')
  let placeDialog = $state(false)
  const placeIds = (name: string) =>
    library.allBooks.filter((b) => sameLocation(b.location, name)).map((b) => b.id)
  async function renamePlace(e: Event) {
    e.preventDefault()
    const from = placeEditing
    const to = placeInput.trim()
    placeDialog = false
    if (!from || !to || to === from) return
    const before = await updateBooks(placeIds(from), { location: to })
    showSnackbar({
      text: `« ${from} » renommé en « ${to} »`,
      action: 'Annuler',
      onAction: () => void restoreBooks(before),
    })
  }
  async function removePlace() {
    const from = placeEditing
    placeDialog = false
    if (!from) return
    const before = await updateBooks(placeIds(from), { location: undefined })
    showSnackbar({
      text: `Lieu « ${from} » retiré de ${before.length} livre(s)`,
      action: 'Annuler',
      onAction: () => void restoreBooks(before),
    })
  }

  // Propriétaires : création, renommage, suppression, choix de ceux affichés.
  let ownerDialog = $state(false)
  let editing = $state<Owner | null>(null)
  let ownerNameInput = $state('')
  let confirmDeleteOwner = $state(false)

  function countOf(id: string): number {
    return library.allBooks.filter((b) => ownerOf(b) === id).length
  }
  function openOwner(o: Owner | null) {
    editing = o
    ownerNameInput = o?.name ?? ''
    ownerDialog = true
  }
  async function saveOwner() {
    const name = ownerNameInput.trim()
    if (!name) return
    ownerDialog = false
    if (editing) await renameOwner(editing.id, name)
    else {
      const o = await addOwner(name)
      showSnackbar(`${o.name} ajouté : choisissez-le à l’ajout d’un livre ou sur sa fiche`)
    }
  }
  async function removeOwner() {
    if (!editing) return
    const name = editing.name
    confirmDeleteOwner = false
    ownerDialog = false
    const n = await deleteOwner(editing.id)
    showSnackbar(n ? `${name} supprimé, ${n} livre(s) repris dans les vôtres` : `${name} supprimé`)
  }
  function toggleVisible(id: string, on: boolean) {
    tick()
    const next = on ? [...library.visibleOwners, id] : library.visibleOwners.filter((x) => x !== id)
    if (!next.length) {
      showSnackbar('Gardez au moins un propriétaire affiché')
      return
    }
    setVisibleOwners(next)
  }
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

<TopAppBar title="Réglages" />

<section>
  <ul class="list">
    <li>
      <a class="list-item ripple" href="#/stats">
        <Icon name="stats" />
        <span class="text">
          <span class="headline">Statistiques</span>
          <span class="supporting">Lus, pages, auteurs, séries, ajouts par mois</span>
        </span>
        <Icon name="chevron" />
      </a>
    </li>
  </ul>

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

  <h2 class="section-title">Propriétaires</h2>
  <p class="supporting-text intro">
    Livres affichés dans la bibliothèque et les séries sur cet appareil.
  </p>
  <ul class="list owners">
    {#each library.owners as o (o.id)}
      {@const shown = library.visibleOwners.includes(o.id)}
      <li>
        <!-- Appui sur la ligne : modifier ; interrupteur : afficher ou masquer ses livres ici. -->
        <button class="list-item" onclick={() => openOwner(o)} aria-label="Modifier {o.name}">
          <Icon name="person" />
          <span class="text">
            <span class="headline">{o.name}</span>
            <span class="supporting">
              {countOf(o.id)} livre{countOf(o.id) > 1 ? 's' : ''}{o.id === ME_ID
                ? ' · propriétaire par défaut'
                : ''}
            </span>
          </span>
        </button>
        <input
          class="switch"
          type="checkbox"
          role="switch"
          aria-label="Afficher les livres de {o.name}"
          checked={shown}
          onchange={(e) => toggleVisible(o.id, e.currentTarget.checked)}
        />
      </li>
    {/each}
  </ul>
  <div class="block">
    <button class="tonal" onclick={() => openOwner(null)}>
      <Icon name="person-add" size={18} />Ajouter un propriétaire
    </button>
  </div>

  <h2 class="section-title">Lieux</h2>
  {#if places.length}
    <ul class="list owners">
      {#each places as p (p.name)}
        <li>
          <span class="list-item">
            <Icon name="place" />
            <span class="text">
              <span class="headline">{p.name}</span>
              <span class="supporting">{p.count} livre{p.count > 1 ? 's' : ''}</span>
            </span>
          </span>
          <button
            class="icon-button"
            aria-label="Modifier {p.name}"
            title="Modifier"
            onclick={() => {
              placeEditing = p.name
              placeInput = p.name
              placeDialog = true
            }}
          >
            <Icon name="edit" />
          </button>
        </li>
      {/each}
    </ul>
  {:else}
    <p class="supporting-text intro">
      Indiquez où se trouve un livre (chez les parents, maison de campagne…) dans le champ « Où » de
      sa fiche, ou pour plusieurs livres à la fois après un appui long.
    </p>
  {/if}

  <h2 class="section-title">Nouveaux tomes</h2>
  <ul class="list">
    <li>
      <label class="list-item ripple">
        <Icon name="new" />
        <span class="text">
          <span class="headline">Signaler les tomes parus</span>
          <span class="supporting">
            Vérifie chaque série une fois par semaine auprès de la BnF{native
              ? ', avec une notification'
              : ''}
          </span>
        </span>
        <input
          class="switch"
          type="checkbox"
          role="switch"
          checked={volumeCheck.enabled}
          onchange={(e) => void setNewVolumeAlerts(e.currentTarget.checked)}
        />
      </label>
    </li>
  </ul>
  {#if volumeCheck.enabled}
    <div class="block">
      <p class="supporting-text">
        La BnF recense un tome après sa parution et son dépôt légal, souvent avec quelques mois de
        retard : pas de tomes annoncés. Les séries sans numéro ou absentes de la BnF ne sont pas
        suivies.
      </p>
      <button class="tonal" disabled={volumeCheck.running} onclick={checkAllNow}>
        <Icon name="sync" size={18} />
        {volumeCheck.running
          ? `Vérification… ${volumeCheck.done}/${volumeCheck.total}`
          : 'Vérifier toutes les séries'}
      </button>
    </div>
  {/if}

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
      {library.allBooks.length} livre{library.allBooks.length > 1 ? 's' : ''} sur cet appareil. Exportez
      une copie de temps en temps si vous le souhaitez.
    </p>
    <div class="actions">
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

<Dialog
  bind:open={ownerDialog}
  title={editing ? 'Modifier le propriétaire' : 'Nouveau propriétaire'}
>
  <form
    id="owner-form"
    onsubmit={(e) => {
      e.preventDefault()
      void saveOwner()
    }}
  >
    <label class="field">
      <span>Prénom ou nom</span>
      <input bind:value={ownerNameInput} enterkeyhint="done" autocomplete="off" />
    </label>
  </form>
  {#snippet actions()}
    {#if editing && editing.id !== ME_ID}
      <button class="text danger" onclick={() => (confirmDeleteOwner = true)}>Supprimer</button>
    {/if}
    <button class="text" onclick={() => (ownerDialog = false)}>Annuler</button>
    <button class="text" type="submit" form="owner-form" disabled={!ownerNameInput.trim()}>
      {editing ? 'Renommer' : 'Ajouter'}
    </button>
  {/snippet}
</Dialog>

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

<Dialog bind:open={placeDialog} title="Modifier le lieu">
  <form id="place-form" onsubmit={renamePlace}>
    <label class="field">
      <span>Nom du lieu</span>
      <input bind:value={placeInput} autocomplete="off" />
    </label>
  </form>
  {#snippet actions()}
    <button class="text" onclick={removePlace}>Retirer des livres</button>
    <button class="text" onclick={() => (placeDialog = false)}>Annuler</button>
    <button class="text" type="submit" form="place-form" disabled={!placeInput.trim()}>
      Renommer
    </button>
  {/snippet}
</Dialog>

<Dialog bind:open={confirmDeleteOwner} title="Supprimer {editing?.name} ?">
  Ses {editing ? countOf(editing.id) : 0} livre(s) restent dans Robliv et deviennent les vôtres.
  {#snippet actions()}
    <button class="text" onclick={() => (confirmDeleteOwner = false)}>Annuler</button>
    <button class="text" onclick={removeOwner}>Supprimer</button>
  {/snippet}
</Dialog>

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
  .export-list {
    margin: 0 -24px;
  }
  .export-list .list-item {
    padding-inline: 24px;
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
  .intro {
    margin: 0;
    padding: 0 var(--gutter) 4px;
  }
  .owners li {
    display: flex;
    align-items: center;
    padding-right: 4px;
  }
  .owners li {
    padding-right: var(--gutter);
  }
  .owners .list-item {
    flex: 1;
    min-width: 0;
    color: var(--md-on-surface-variant);
  }
  h2 + .block {
    margin-bottom: 8px;
  }
</style>
