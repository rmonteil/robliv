<script lang="ts">
  import { placesOf, sameLocation } from '../core/locations'
  import { tick } from '../lib/haptics'
  import { library } from '../lib/store.svelte'

  /**
   * Lieux connus en puces sous un champ « Où » : <datalist> n'affiche rien dans la WebView
   * Android. Propose tous les lieux sauf celui saisi, filtrés par la saisie.
   */
  let { value, onpick }: { value: string; onpick: (name: string) => void } = $props()

  const choices = $derived.by(() => {
    const typed = value.trim().toLocaleLowerCase('fr')
    const all = placesOf(library.allBooks, library.places)
    // Lieu déjà choisi : on propose les autres ; saisie partielle : on filtre.
    if (all.some((p) => sameLocation(p.name, value))) {
      return all.filter((p) => !sameLocation(p.name, value))
    }
    return all.filter((p) => p.name.toLocaleLowerCase('fr').includes(typed))
  })
</script>

{#if choices.length}
  <div class="place-chips" role="group" aria-label="Lieux connus">
    {#each choices as p (p.name)}
      <!-- Zone tactile de 48 px autour d'une puce de 32 px ; l'onde reste sur la puce. -->
      <button
        type="button"
        class="place-chip"
        data-no-ripple
        onclick={() => {
          tick()
          onpick(p.name)
        }}
      >
        <span class="chip ripple">{p.name}</span>
      </button>
    {/each}
  </div>
{/if}

<style>
  .place-chips {
    display: flex;
    flex-wrap: wrap;
    column-gap: 8px;
  }
  .place-chip {
    min-height: 48px;
    padding: 0;
    border: none;
    background: none;
    border-radius: 0;
  }
  .place-chip::after {
    display: none;
  }
  .chip {
    display: inline-flex;
    align-items: center;
  }
</style>
