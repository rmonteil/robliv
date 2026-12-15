<script lang="ts">
  import { coverCandidates, isPlaceholder } from '../core/covers'
  import type { Book } from '../core/types'
  import { rememberCover } from '../db/books'

  let {
    book,
    size = 'md',
    shown = $bindable(),
  }: {
    book: Book
    size?: 'sm' | 'md' | 'lg'
    /** Adresse de l'image réellement affichée (undefined tant qu'aucune n'a chargé). */
    shown?: string
  } = $props()
  const sources = $derived(coverCandidates(book))
  let attempt = $state(0)
  const src = $derived(sources[attempt])
  $effect.pre(() => {
    void sources
    attempt = 0
    shown = undefined
  })

  function loaded(e: Event) {
    const img = e.currentTarget as HTMLImageElement
    if (isPlaceholder(img.naturalWidth, img.naturalHeight)) {
      attempt++
      return
    }
    shown = src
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

<div class="cover {size}" class:ph={!src} style:--hue={hue}>
  {#if src}
    <img {src} alt="" loading="lazy" decoding="async" onload={loaded} onerror={() => attempt++} />
  {:else if size === 'sm'}
    <span>{initials}</span>
  {:else}
    <!-- Sans image : une couverture sobre avec le titre, plus lisible que des initiales. -->
    <span class="ph-title">{book.title || book.isbn13 || 'Sans titre'}</span>
    {#if book.authors[0]}<span class="ph-author">{book.authors[0]}</span>{/if}
  {/if}
</div>

<style>
  .cover {
    flex: none;
    aspect-ratio: 2 / 3;
    border-radius: var(--md-shape-xs);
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
    width: 48px;
    font: var(--md-label-medium);
  }
  .md {
    width: 100%;
  }
  .lg {
    width: 8rem;
  }
  .md.ph,
  .lg.ph {
    place-items: start;
    align-content: space-between;
    padding: 12% 10%;
    font-weight: 400;
    letter-spacing: 0;
  }
  .ph-title {
    font: var(--md-title-small);
    overflow-wrap: anywhere;
    display: -webkit-box;
    -webkit-line-clamp: 5;
    line-clamp: 5;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .ph-author {
    font: var(--md-label-small);
    opacity: 0.8;
  }
  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
</style>
