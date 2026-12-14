<script lang="ts">
  import type { IconName } from './icons'
  import { onBack } from '../lib/native.svelte'
  import Icon from './Icon.svelte'

  /** Menu M3 déroulant, ancré sous son bouton icône. Se ferme par le retour Android. */
  type Item = { label: string; value: string }
  let {
    icon,
    label,
    items,
    value,
    onselect,
  }: {
    icon: IconName
    label: string
    items: Item[]
    value?: string
    onselect: (value: string) => void
  } = $props()

  let open = $state(false)
  $effect(() => {
    if (!open) return
    const off = onBack(() => (open = false))
    const outside = (e: PointerEvent) => {
      if (!(e.target as Element).closest('.menu-wrap')) open = false
    }
    addEventListener('pointerdown', outside)
    return () => {
      off()
      removeEventListener('pointerdown', outside)
    }
  })
</script>

<div class="menu-wrap">
  <button
    class="icon-button"
    aria-label={label}
    title={label}
    aria-haspopup="menu"
    aria-expanded={open}
    onclick={() => (open = !open)}
  >
    <Icon name={icon} />
  </button>
  {#if open}
    <div class="menu" role="menu">
      {#each items as item (item.value)}
        <button
          role="menuitemradio"
          aria-checked={value === item.value}
          class="item"
          onclick={() => {
            onselect(item.value)
            open = false
          }}
        >
          <span>{item.label}</span>
          {#if value === item.value}<Icon name="check" />{/if}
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
