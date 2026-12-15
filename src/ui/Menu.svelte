<script lang="ts" module>
  /** Fermeture du menu ouvert : un seul menu ouvert à la fois dans toute l'app. */
  let closeOpen: (() => void) | undefined
</script>

<script lang="ts">
  import type { IconName } from './icons'
  import { onBack } from '../lib/native.svelte'
  import Icon from './Icon.svelte'

  /** Menu M3 déroulant, ancré sous son bouton icône. Se ferme par le retour Android. */
  type Item = { label: string; value: string }
  let {
    icon = 'more',
    label,
    items,
    value,
    onselect,
    chip,
    active = false,
    selected,
  }: {
    icon?: IconName
    label: string
    items: Item[]
    value?: string
    onselect: (value: string) => void
    /** Déclencheur en puce de filtre (texte + flèche) au lieu d'un bouton icône. */
    chip?: string
    /** Puce à l'état sélectionné (un filtre est appliqué). */
    active?: boolean
    /** Choix multiple : valeurs cochées ; le menu reste ouvert à chaque appui. */
    selected?: string[]
  } = $props()
  const checked = (v: string) => (selected ? selected.includes(v) : value === v)

  let open = $state(false)
  let trigger = $state<HTMLButtonElement>()
  let wrap = $state<HTMLDivElement>()
  /** Position du menu d'une puce : fixe, pour ne pas être rogné par une rangée qui défile. */
  let pos = $state('')
  function toggle() {
    if (!open && chip) {
      const r = trigger!.getBoundingClientRect()
      const left = Math.min(r.left, innerWidth - 220)
      pos = `position: fixed; left: ${Math.max(8, left)}px; top: ${r.bottom + 4}px; right: auto;`
    }
    open = !open
  }
  $effect(() => {
    if (!open) return
    const close = () => (open = false)
    // Ouvrir ce menu ferme celui qui était ouvert.
    if (closeOpen !== close) closeOpen?.()
    closeOpen = close
    const off = onBack(close)
    const outside = (e: PointerEvent) => {
      if (!wrap?.contains(e.target as Node)) open = false
    }
    addEventListener('pointerdown', outside)
    return () => {
      off()
      if (closeOpen === close) closeOpen = undefined
      removeEventListener('pointerdown', outside)
    }
  })
</script>

<div class="menu-wrap" bind:this={wrap}>
  {#if chip}
    <button
      bind:this={trigger}
      class="chip"
      class:on={active}
      aria-label={label}
      aria-haspopup="menu"
      aria-expanded={open}
      onclick={toggle}
    >
      {#if active}<Icon name="check" size={18} />{/if}{chip}<Icon name="dropdown" size={18} />
    </button>
  {:else}
    <button
      bind:this={trigger}
      class="icon-button"
      aria-label={label}
      title={label}
      aria-haspopup="menu"
      aria-expanded={open}
      onclick={toggle}
    >
      <Icon name={icon} />
    </button>
  {/if}
  {#if open}
    <div class="menu" class:from-chip={!!chip} role="menu" style={pos}>
      {#each items as item (item.value)}
        <button
          role={selected ? 'menuitemcheckbox' : 'menuitemradio'}
          aria-checked={checked(item.value)}
          class="item"
          onclick={() => {
            onselect(item.value)
            if (!selected) open = false
          }}
        >
          <span>{item.label}</span>
          {#if checked(item.value)}<Icon name="check" />{/if}
        </button>
      {/each}
    </div>
  {/if}
</div>

<style>
  .menu-wrap {
    position: relative;
  }
  .menu {
    position: absolute;
    right: 4px;
    top: calc(100% - 4px);
    z-index: 20;
    min-width: 180px;
    padding: 8px 0;
    border-radius: var(--md-shape-xs);
    background: var(--md-surface-container);
    box-shadow: var(--md-elev-3);
    transform-origin: top right;
    animation: menu-in var(--md-dur-short) var(--md-ease-decel);
  }
  .menu.from-chip {
    transform-origin: top left;
    max-height: 60vh;
    overflow-y: auto;
  }
  .item {
    width: 100%;
    border: none;
    border-radius: 0;
    min-height: 48px;
    padding: 0 12px 0 16px;
    justify-content: space-between;
    color: var(--md-on-surface);
    font: var(--md-body-large);
  }
  @keyframes menu-in {
    from {
      opacity: 0;
      transform: scaleY(0.8);
    }
  }
</style>
