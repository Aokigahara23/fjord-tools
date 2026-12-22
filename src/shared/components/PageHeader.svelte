<script lang="ts">
  let { title, description }: { title: string; description?: string } = $props()
</script>

<header>
  <h1>{title}</h1>
  {#if description}
    <p>{description}</p>
  {/if}
</header>

<style>
  h1 {
    margin: 0;
    font: 400 clamp(32px, 5vw, 46px)/1.2 var(--font-heading);
  }

  p {
    color: var(--muted);
    margin: 6px 0 0;
  }

  header {
    margin-bottom: 26px;
  }
</style>
