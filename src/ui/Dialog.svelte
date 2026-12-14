<script lang="ts">
  import type { Snippet } from 'svelte'
  import { onBack } from '../lib/native.svelte'

  /**
   * Dialogue M3 « basic » : coins de 28 px, surface-container-high, actions texte à droite.
   * Se ferme par le retour Android, Échap ou un appui sur le voile.
   */
  let {
    open = $bindable(false),
    title,
    children,
    actions,
  }: { open: boolean; title: string; children?: Snippet; actions: Snippet } = $props()

  let dialog: HTMLDialogElement

  $effect(() => {
    if (!open) return
    dialog.showModal()
    const off = onBack(() => (open = false))
    return () => {
      off()
      dialog.close()
    }
  })
</script>

<dialog
  bind:this={dialog}
  onclose={() => (open = false)}
  onclick={(e) => e.target === dialog && (open = false)}
>
  <h2>{title}</h2>
  {#if children}<div class="content">{@render children()}</div>{/if}
  <div class="actions">{@render actions()}</div>
</dialog>

<style>
  dialog {
    border: none;
    padding: 24px;
    width: min(calc(100vw - 48px), 560px);
    min-width: 280px;
    border-radius: var(--md-shape-xl);
    background: var(--md-surface-container-high);
    color: var(--md-on-surface);
  }
  dialog[open] {
    animation: dialog-in var(--md-dur-medium) var(--md-ease-decel);
  }
  dialog::backdrop {
    background: rgb(0 0 0 / 0.32);
  }
  h2 {
    font: var(--md-headline-small);
    margin-bottom: 16px;
  }
  .content {
    font: var(--md-body-medium);
    color: var(--md-on-surface-variant);
  }
  .actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 24px;
  }
  .actions :global(button) {
    border-color: transparent;
    padding: 0 12px;
  }
  @keyframes dialog-in {
    from {
      opacity: 0;
      transform: scale(0.9);
    }
  }
</style>
