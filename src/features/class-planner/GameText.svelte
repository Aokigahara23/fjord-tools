<script lang="ts">
  import { effects, asset, type Segment } from './library'
  import ReferencePopover from './ReferencePopover.svelte'
  let { parts }: { parts: Segment[] } = $props()
</script>

{#snippet renderText(items: Segment[], trail: string[])}
  {#each items as part}
    {#if part.ref && effects[part.ref] && !trail.includes(part.ref)}
      <ReferencePopover name={effects[part.ref].name} label={part.text}>
        <strong>{#if effects[part.ref].icon}<img src={asset(effects[part.ref].icon!)} alt="" />{/if}{effects[part.ref].name}</strong>
        {@render renderText(effects[part.ref].parts, [...trail, part.ref])}
        {#if effects[part.ref].partial}<small>Some values are unavailable.</small>{/if}
      </ReferencePopover>
    {:else if part.icon}
      <i aria-hidden="true" style:mask-image={'url("' + asset(part.icon) + '")'}></i>
    {:else if part.color || part.strong}
      <span class={{bold: part.strong}} style:color={part.color}>{part.text}</span>
    {:else}
      {part.text}
    {/if}
  {/each}
{/snippet}

{@render renderText(parts, [])}

<style>
  strong { display: flex; align-items: center; gap: 8px; color: var(--trait); margin-bottom: 6px; }
  img { width: 30px; height: 30px; object-fit: contain; }
  .bold { font-weight: bold; }
  i { display: inline-block; width: 1.25em; height: 1.25em; vertical-align: -.25em;
    mask: center / contain no-repeat; mask-mode: luminance; background: currentColor; }
  small { display: block; color: var(--muted); margin-top: 5px; }
</style>
