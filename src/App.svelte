<script lang="ts">
  import { defaultPath, resolveRoute, routes } from './app/routes'

  let current = $state.raw(resolveRoute(location.hash))
</script>

<svelte:window onhashchange={() => current = resolveRoute(location.hash)} />

<svelte:head>
  <title>{current?.title ?? 'Page not found'} | Fjord Tools</title>
</svelte:head>

<header class="mast">
  <a href="#{defaultPath}">
    <svg aria-hidden="true" width="32" height="32" viewBox="0 0 32 32"
      fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round">
      <circle cx="16" cy="16" r="15" />
      <path d="M3 23.5 13 8l9 14M17.5 15l4-5 8 12.5M10 12.65l2.5 1.1 2-1.6 2 1.3" />
    </svg>
    Fjord Tools
  </a>
  {#if routes.length > 1}
    <nav aria-label="Tools">
      {#each routes as route (route.path)}
        <a href="#{route.path}" aria-current={current === route ? 'page' : undefined}>
          {route.title}
        </a>
      {/each}
    </nav>
  {/if}
</header>

<main>
  {#if current}
    <current.page />
  {:else}
    <h1>Page not found</h1>
    <a href="#{defaultPath}">Back to tools</a>
  {/if}
</main>

<style>
  .mast {
    border-bottom: 1px solid var(--line);
    padding: 16px 5%;
    background: var(--mast);
  }

  .mast a {
    font: bold 18px var(--font-heading);
    text-decoration: none;
    letter-spacing: 2px;
    text-transform: uppercase;
  }

  .mast > a {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    vertical-align: middle;
  }

  main {
    width: min(1180px, 92%);
    margin: 32px auto 80px;
  }
</style>
