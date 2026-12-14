<script lang="ts">
  import { coverCandidates, isPlaceholder } from '../core/covers'
  import type { Book } from '../core/types'
  import { rememberCover } from '../db/books'

  let { book, size = 'md' }: { book: Book; size?: 'sm' | 'md' | 'lg' } = $props()
  const sources = $derived(coverCandidates(book))
  let attempt = $state(0)
  const src = $derived(sources[attempt])
  $effect.pre(() => {
    void sources
    attempt = 0
  })

  function loaded(e: Event) {
    const img = e.currentTarget as HTMLImageElement
    if (isPlaceholder(img.naturalWidth, img.naturalHeight)) {
      attempt++
      return
    }
    // Couverture trouvée par repli : mémorisée sur le livre (et donc synchronisée).
    if (src && src !== book.coverUrl && !book.coverUrl?.startsWith('data:')) {
      void rememberCover(book.id, src)
    }
  }

  const initials = $derived(
    (book.title || '?')
      .replace(/^(l'|le |la |les |un |une |the )/i, '')
      .slice(0, 2)
      .toUpperCase(),
  )
  // Teinte stable par titre, dans les bleus et gris-bleus.
  const hue = $derived(
    200 + ([...(book.title || book.id)].reduce((h, c) => h + c.charCodeAt(0), 0) % 40),
  )
</script>

<div class="cover {size}" style:--hue={hue}>
  {#if src}
    <img {src} alt="" loading="lazy" decoding="async" onload={loaded} onerror={() => attempt++} />
  {:else}
    <span>{initials}</span>
  {/if}
</div>

<style>
  .cover {
    flex: none;
    aspect-ratio: 2 / 3;
    border-radius: 4px;
    overflow: hidden;
    display: grid;
    place-items: center;
    background: hsl(var(--hue) 30% var(--cover-l));
    color: hsl(var(--hue) 35% var(--cover-fg-l));
    font-weight: 600;
    letter-spacing: 0.02em;
    box-shadow: 0 1px 2px rgb(0 0 0 / 0.08);
  }
  .sm {
    width: 2.6rem;
    font-size: 0.75rem;
  }
  .md {
    width: 100%;
    font-size: 1.4rem;
  }
  .lg {
    width: 8rem;
    font-size: 2rem;
  }
  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
</style>
