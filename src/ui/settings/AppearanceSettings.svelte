<script lang="ts" module>
  import type { Theme } from '../../lib/theme'
  export const THEMES: { value: Theme; label: string }[] = [
    { value: 'light', label: 'Clair' },
    { value: 'dark', label: 'Sombre' },
    { value: 'system', label: 'Appareil' },
  ]
</script>

<script lang="ts">
  import { tick } from '../../lib/haptics'
  import { getShowMissingDefault, setShowMissingDefault } from '../../lib/seriesView.svelte'
  import { getTheme, setTheme } from '../../lib/theme'
  import Icon from '../Icon.svelte'

  let theme = $state<Theme>(getTheme())
  let showMissing = $state(getShowMissingDefault())
</script>

<h2 class="section-title">Thème</h2>
<div class="settings-block">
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
  <p class="supporting-text">« Appareil » suit le mode sombre du téléphone ou de l’ordinateur.</p>
</div>

<h2 class="section-title">Séries</h2>
<ul class="list">
  <li>
    <label class="list-item ripple">
      <Icon name="visibility" />
      <span class="text">
        <span class="headline">Afficher les tomes manquants</span>
        <span class="supporting">
          Par défaut dans une série, grisés entre les tomes possédés. Le bouton de la barre d’app
          les affiche ou les cache.
        </span>
      </span>
      <input
        class="switch"
        type="checkbox"
        role="switch"
        checked={showMissing}
        onchange={(e) => {
          tick()
          showMissing = e.currentTarget.checked
          setShowMissingDefault(showMissing)
        }}
      />
    </label>
  </li>
</ul>

<style>
  .segmented {
    width: 100%;
    max-width: 28rem;
  }
</style>
