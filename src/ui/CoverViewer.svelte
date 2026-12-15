<script lang="ts">
  import { applyTheme, getTheme } from '../lib/theme'
  import { onBack, setSystemBarsDark } from '../lib/native.svelte'
  import { isPlaceholder } from '../core/covers'
  import {
    IDENTITY,
    MAX_SCALE,
    MIN_SCALE,
    clampZoom,
    panBy,
    toggleZoom,
    zoomAt,
    type Zoom,
    type ZoomBox,
  } from '../core/zoom'
  import Icon from './Icon.svelte'

  /**
   * Couverture en plein écran sur fond noir, comme Google Photos :
   * pincement ou double appui pour zoomer, glisser pour se déplacer ;
   * sur ordinateur, molette, double clic, boutons + / − et touches + − 0.
   * Se ferme par la croix, le retour Android ou Échap.
   */
  let { open = $bindable(false), src, alt }: { open: boolean; src: string; alt: string } = $props()

  let dialog: HTMLDialogElement
  let stage = $state<HTMLDivElement>()
  let img = $state<HTMLImageElement>()
  let z = $state<Zoom>(IDENTITY)
  /** Pendant un geste, pas de transition (l'image suit le doigt). */
  let gesturing = $state(false)

  // Open Library : la version « L » est bien plus nette que la vignette « M » de la fiche.
  const large = $derived(src.replace(/(covers\.openlibrary\.org\/.*)-M\.jpg/, '$1-L.jpg'))
  let current = $state('')
  $effect.pre(() => {
    current = large
  })
  function fallback() {
    if (current !== src) current = src
  }
  function loaded(e: Event) {
    const i = e.currentTarget as HTMLImageElement
    if (isPlaceholder(i.naturalWidth, i.naturalHeight)) fallback()
  }

  $effect(() => {
    if (!open) return
    z = IDENTITY
    dialog.showModal()
    // Fond noir : icônes de la barre d'état en clair, comme le scanner.
    setSystemBarsDark(true)
    const off = onBack(() => (open = false))
    return () => {
      off()
      dialog.close()
      applyTheme(getTheme())
    }
  })

  function box(): ZoomBox {
    return {
      stageW: stage?.clientWidth ?? 0,
      stageH: stage?.clientHeight ?? 0,
      imageW: img?.offsetWidth ?? 0,
      imageH: img?.offsetHeight ?? 0,
    }
  }
  /** Point de l'écran relatif au centre de la scène. */
  function local(x: number, y: number): [number, number] {
    const r = stage!.getBoundingClientRect()
    return [x - r.left - r.width / 2, y - r.top - r.height / 2]
  }

  // Gestes au pointeur (doigts et souris).
  const pointers = new Map<number, { x: number; y: number }>()
  let pinch: { dist: number; mid: [number, number]; z: Zoom } | undefined
  let lastTap = { t: 0, x: 0, y: 0 }
  let moved = false

  function pinchState() {
    const [a, b] = [...pointers.values()]
    return {
      dist: Math.hypot(a.x - b.x, a.y - b.y),
      mid: local((a.x + b.x) / 2, (a.y + b.y) / 2),
    }
  }

  function down(e: PointerEvent) {
    try {
      stage!.setPointerCapture(e.pointerId)
    } catch {
      // Pointeur déjà relâché : sans importance.
    }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    gesturing = true
    moved = false
    if (pointers.size === 2) pinch = { ...pinchState(), z }
  }

  function move(e: PointerEvent) {
    const p = pointers.get(e.pointerId)
    if (!p) return
    const dx = e.clientX - p.x
    const dy = e.clientY - p.y
    if (Math.abs(dx) + Math.abs(dy) > 2) moved = true
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.size === 2 && pinch) {
      const now = pinchState()
      const zoomed = zoomAt(pinch.z, now.dist / pinch.dist, pinch.mid[0], pinch.mid[1], box())
      z = panBy(zoomed, now.mid[0] - pinch.mid[0], now.mid[1] - pinch.mid[1], box())
    } else if (pointers.size === 1 && z.scale > MIN_SCALE) {
      z = panBy(z, dx, dy, box())
    }
  }

  function up(e: PointerEvent) {
    if (!pointers.delete(e.pointerId)) return
    if (pointers.size < 2) pinch = undefined
    if (pointers.size > 0) return
    gesturing = false
    if (moved) return
    // Double appui (ou double clic) : zoom sur le point touché, ou retour à l'image entière.
    const now = performance.now()
    const near = Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 32
    if (now - lastTap.t < 300 && near) {
      const [x, y] = local(e.clientX, e.clientY)
      z = toggleZoom(z, x, y, box())
      lastTap = { t: 0, x: 0, y: 0 }
    } else {
      lastTap = { t: now, x: e.clientX, y: e.clientY }
    }
  }

  function wheel(e: WheelEvent) {
    e.preventDefault()
    const [x, y] = local(e.clientX, e.clientY)
    z = zoomAt(z, Math.exp(-e.deltaY * 0.002), x, y, box())
  }

  function step(factor: number) {
    z = zoomAt(z, factor, 0, 0, box())
  }

  function key(e: KeyboardEvent) {
    if (e.key === '+' || e.key === '=') step(1.5)
    else if (e.key === '-') step(1 / 1.5)
    else if (e.key === '0') z = IDENTITY
    else return
    e.preventDefault()
  }

  // La molette doit pouvoir empêcher le défilement de la page : écouteur non passif.
  $effect(() => {
    if (!stage) return
    stage.addEventListener('wheel', wheel, { passive: false })
    return () => stage?.removeEventListener('wheel', wheel)
  })
</script>

<svelte:window onresize={() => (z = clampZoom(z, box()))} />

<dialog
  bind:this={dialog}
  class="viewer"
  aria-label="Couverture : {alt}"
  onclose={() => (open = false)}
  onkeydown={key}
>
  {#if open}
    <div
      class="stage"
      bind:this={stage}
      onpointerdown={down}
      onpointermove={move}
      onpointerup={up}
      onpointercancel={up}
      role="presentation"
    >
      <img
        bind:this={img}
        src={current}
        {alt}
        draggable="false"
        class:animate={!gesturing}
        style:transform="translate({z.x}px, {z.y}px) scale({z.scale})"
        onload={loaded}
        onerror={fallback}
      />
    </div>
    <div class="bar">
      <button class="icon-button" onclick={() => (open = false)} aria-label="Fermer" title="Fermer">
        <Icon name="close" />
      </button>
      <span class="spacer"></span>
      <button
        class="icon-button"
        onclick={() => step(1 / 1.5)}
        disabled={z.scale <= MIN_SCALE}
        aria-label="Dézoomer"
        title="Dézoomer"
      >
        <Icon name="zoom-out" />
      </button>
      <button
        class="icon-button"
        onclick={() => step(1.5)}
        disabled={z.scale >= MAX_SCALE}
        aria-label="Zoomer"
        title="Zoomer"
      >
        <Icon name="zoom-in" />
      </button>
    </div>
  {/if}
</dialog>

<style>
  .viewer {
    position: fixed;
    inset: 0;
    width: 100%;
    height: 100%;
    max-width: none;
    max-height: none;
    margin: 0;
    padding: 0;
    border: none;
    background: var(--md-scrim);
    color: var(--on-scrim);
    overflow: hidden;
  }
  .viewer[open] {
    animation: viewer-in var(--md-dur-medium) var(--md-ease-decel);
  }
  .viewer::backdrop {
    background: var(--md-scrim);
  }
  .stage {
    position: absolute;
    inset: 0;
    padding: var(--inset-top) var(--inset-right) var(--inset-bottom) var(--inset-left);
    box-sizing: border-box;
    display: flex;
    align-items: center;
    justify-content: center;
    touch-action: none;
    user-select: none;
    cursor: zoom-in;
  }
  img {
    max-width: 100%;
    max-height: 100%;
    min-width: 0;
    min-height: 0;
    object-fit: contain;
    transform-origin: center;
    will-change: transform;
    -webkit-user-drag: none;
  }
  img.animate {
    transition: transform var(--md-dur-medium) var(--md-ease);
  }
  .bar {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    display: flex;
    align-items: center;
    padding: calc(8px + var(--inset-top)) calc(4px + var(--inset-right)) 8px
      calc(4px + var(--inset-left));
    pointer-events: none;
  }
  .bar button {
    pointer-events: auto;
    color: var(--on-scrim);
  }
  .bar button:disabled {
    opacity: 0.38;
  }
  .spacer {
    flex: 1;
  }
  @keyframes viewer-in {
    from {
      opacity: 0;
    }
  }
</style>
