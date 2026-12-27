<script lang="ts">
  let { origin, icon, size = 36 }: { origin: string; icon: string; size?: number } = $props()
</script>

<i aria-hidden="true" title={origin} style:width={size + 'px'} style:height={size + 'px'}
  style:mask-image={`url("${icon}")`}></i>

<style>
  i {
    display: inline-block;
    background: var(--gold);
    mask: center / contain no-repeat;
    flex: none;
  }
</style>
