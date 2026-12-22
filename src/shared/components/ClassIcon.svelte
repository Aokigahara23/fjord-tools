<script module lang="ts">
  const icons = import.meta.glob<string>('../icons/classes/*.webp', {
    eager: true, import: 'default', query: '?url',
  })
</script>

<script lang="ts">
  let { origin, size = 36 }: { origin: string; size?: number } = $props()
  let slug = $derived(origin.toLowerCase().replace(/ +/g, '-'))
  let src = $derived(icons['../icons/classes/' + slug + '.webp'])
</script>

{#if src}
  <img {src} width={size} height={size} alt="" title={origin} />
{/if}

<style>
  img {
    object-fit: contain;
    flex: none;
  }
</style>
