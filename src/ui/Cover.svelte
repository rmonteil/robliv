<script lang="ts">
  import type { Book } from '../core/types'

  let { book, size = 'md' }: { book: Book; size?: 'sm' | 'md' | 'lg' } = $props()
  /** Couvertures à essayer dans l'ordre ; Open Library par ISBN en dernier recours. */
  const sources = $derived(
    [
      book.coverUrl,
      book.isbn13 && `https://covers.openlibrary.org/b/isbn/${book.isbn13}-M.jpg?default=false`,
    ].filter((u): u is string => !!u && u !== ''),
  )
  let attempt = $state(0)
  const src = $derived(sources[attempt])
  $effect.pre(() => {
    void sources
    attempt = 0
  })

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
    <img {src} alt="" loading="lazy" decoding="async" onerror={() => attempt++} />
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
