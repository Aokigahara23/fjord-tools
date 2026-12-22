<script lang="ts">
  import ElementalText from '../../shared/components/ElementalText.svelte'
  import type { Trait } from './planner'

  let { trait }: { trait: Trait } = $props()
</script>

<p class="description">
  {#each trait.summaryParts as part}
    {#if part.effect}
      <strong>{part.text}</strong>
    {:else}
      <ElementalText text={part.text} />
    {/if}
  {/each}
</p>
{#each trait.related as entry}
  <p><strong>{entry.name}</strong> · <ElementalText text={entry.description} /></p>
{/each}
{#if trait.tags.length}
  <p>{trait.tags.join(' · ')}</p>
{/if}

<style>
  p {
    margin: 5px 0;
    color: var(--muted);
    font-size: 13px;
  }

  .description {
    white-space: pre-line;
  }
</style>
