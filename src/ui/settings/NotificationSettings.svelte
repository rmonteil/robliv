<script lang="ts">
  import { Capacitor } from '@capacitor/core'
  import { monthly, setMonthlyRecap } from '../../lib/monthlyRecap.svelte'
  import { runChecks, setNewVolumeAlerts, volumeCheck } from '../../lib/newVolumes.svelte'
  import { tick } from '../../lib/haptics'
  import { showSnackbar } from '../../lib/snackbar.svelte'
  import Icon from '../Icon.svelte'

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
</script>

<ul class="list">
  <li>
    <label class="list-item ripple" class:disabled={!native}>
      <Icon name="stats" />
      <span class="text">
        <span class="headline">Bilan mensuel</span>
        <span class="supporting">
          {native
            ? 'Le 1er du mois à 10 h : livres ajoutés et lus le mois précédent'
            : 'Dans l’app Android seulement'}
        </span>
      </span>
      <input
        class="switch"
        type="checkbox"
        role="switch"
        disabled={!native}
        checked={native && monthly.enabled}
        onchange={(e) => {
          tick()
          void setMonthlyRecap(e.currentTarget.checked)
        }}
      />
    </label>
  </li>
  <li>
    <label class="list-item ripple">
      <Icon name="new" />
      <span class="text">
        <span class="headline">Nouveaux tomes</span>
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
        onchange={(e) => {
          tick()
          void setNewVolumeAlerts(e.currentTarget.checked)
        }}
      />
    </label>
  </li>
</ul>
{#if volumeCheck.enabled}
  <div class="settings-block">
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

<h2 class="section-title">Rappels de prêt</h2>
<p class="supporting-text settings-intro">
  {native
    ? 'Quand vous fixez une date de retour à un prêt, Robliv vous le rappelle ce jour-là à 10 h.'
    : 'Dans l’app Android, Robliv rappelle la date de retour d’un prêt ce jour-là à 10 h.'}
</p>

<style>
  .disabled {
    opacity: 0.6;
  }
</style>
