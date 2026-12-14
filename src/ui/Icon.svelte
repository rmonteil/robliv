<script lang="ts">
  import { ICONS, type IconName } from './icons'

  let { name, size = 24 }: { name: IconName; size?: number } = $props()
</script>

<svg
  class="icon"
  viewBox="0 -960 960 960"
  style:width="{size}px"
  style:height="{size}px"
  aria-hidden="true"
>
  <path d={ICONS[name]} />
</svg>
