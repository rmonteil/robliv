<script lang="ts">
  import type { Snippet } from 'svelte'
  import { handleBack } from '../lib/native.svelte'
  import Icon from './Icon.svelte'

  /**
   * Barre d'application M3 (« small top app bar ») : 64 px, collée en haut, sous la barre d'état.
   * Elle prend la teinte surface-container quand le contenu défile dessous.
   * - back : flèche de retour à gauche (écrans enfants) ;
   * - title : titre (title-large) ;
   * - actions : boutons icônes à droite ;
   * - children : contenu libre à la place du titre (ex. barre de recherche).
   */
  let {
    title = '',
    back = false,
    close = false,
    actions,
    children,
  }: {
    title?: string
    back?: boolean
    /** Croix au lieu de la flèche (mode sélection). */
    close?: boolean
    actions?: Snippet
    children?: Snippet
  } = $props()

  let scrolled = $state(false)
  $effect(() => {
    const update = () => (scrolled = scrollY > 4)
    update()
    addEventListener('scroll', update, { passive: true })
    return () => removeEventListener('scroll', update)
  })
</script>

<header class="app-bar" class:scrolled>
  <div class="row">
    {#if back}
      <button
        class="icon-button nav-icon"
        onclick={handleBack}
        aria-label={close ? 'Fermer' : 'Retour'}
      >
        <Icon name={close ? 'close' : 'back'} />
      </button>
    {/if}
    {#if children}
      <div class="slot">{@render children()}</div>
    {:else}
      <h1 class:with-back={back}>{title}</h1>
    {/if}
    {#if actions}<div class="actions">{@render actions()}</div>{/if}
  </div>
</header>

<style>
  .app-bar {
    position: sticky;
    top: 0;
    z-index: 5;
    background: var(--md-surface);
    padding-top: var(--inset-top);
    transition: background-color var(--md-dur-short) linear;
    view-transition-name: app-bar;
  }
  .app-bar.scrolled {
    background: var(--md-surface-container);
  }
  .row {
    height: var(--appbar-h);
    display: flex;
    align-items: center;
    padding: 0 4px 0 var(--gutter);
    gap: 4px;
  }
  .nav-icon {
    margin-left: -12px;
    color: var(--md-on-surface);
  }
  h1 {
    flex: 1;
    min-width: 0;
    font: var(--md-title-large);
    color: var(--md-on-surface);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .slot {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
  }
  .actions {
    display: flex;
    align-items: center;
  }
</style>
