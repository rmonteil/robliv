<script lang="ts">
  import type { Book } from '../core/types'

  let { book, size = 'md' }: { book: Book; size?: 'sm' | 'md' | 'lg' } = $props()
  let failed = $state(false)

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
  {#if book.coverUrl && !failed}
    <img
      src={book.coverUrl}
      alt=""
      loading="lazy"
      decoding="async"
      onerror={() => (failed = true)}
    />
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
    background: hsl(var(--hue) 30% 85%);
    color: hsl(var(--hue) 35% 35%);
    font-weight: 600;
    letter-spacing: 0.02em;
    box-shadow: 0 1px 2px rgb(0 0 0 / 0.08);
  }
  @media (prefers-color-scheme: dark) {
    .cover {
      background: hsl(var(--hue) 25% 25%);
      color: hsl(var(--hue) 40% 75%);
    }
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
