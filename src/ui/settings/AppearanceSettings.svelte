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
  import { getTheme, setTheme } from '../../lib/theme'
  import Icon from '../Icon.svelte'

  let theme = $state<Theme>(getTheme())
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

<style>
  .segmented {
    width: 100%;
    max-width: 28rem;
  }
</style>
