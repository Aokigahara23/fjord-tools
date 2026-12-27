<script lang="ts">
  import ClassIcon from '../../shared/components/ClassIcon.svelte'
  import type { Snippet } from 'svelte'
  import { slots, asset, classIcons, type Build, type Trait } from './library'

  let { build, target, selectSlot, remove, clearBuild, description }: {
    build: Build
    target: number | null
    selectSlot: (index: number) => void
    remove: (index: number) => void
    clearBuild: () => void
    description: Snippet<[Trait]>
  } = $props()

  let count = $derived(build.filter(Boolean).length)
  let insight = $derived(build.reduce((sum, trait) => sum + (trait?.cost ?? 0), 0))
</script>

<aside class="planner-panel">
  <div class="planner-row"><h2>Your traits</h2><span aria-live="polite">{count} / {slots.length}</span></div>
  <p>Choose a slot to fill or replace it.</p>
  {#each build as trait, i}
    <div class={['slot', { selected: target === i }]} data-type={slots[i]}>
      <button class={['pick', { filled: !!trait }]} aria-pressed={target === i} onclick={() => selectSlot(i)}>
        {#if trait}<ClassIcon origin={trait.origin} icon={asset(classIcons[trait.origin])} size={26} />{/if}
        <span class="number">0{i + 1}</span>
        <span><small class="planner-category">{slots[i]}</small>{trait?.name ?? 'Empty slot'}</span>
      </button>
      {#if trait}
        <button class="remove" aria-label="Remove {trait.name}" onclick={() => remove(i)}>×</button>
        <div class="slot-description">{@render description(trait)}</div>
      {:else}
        <span class="plus">+</span>
      {/if}
    </div>
  {/each}
  <div class="planner-row total">
    <span>{insight.toLocaleString('en-US')} insight</span>
    <button disabled={!count} onclick={clearBuild}>Clear all</button>
  </div>
</aside>

<style>
  aside {
    position: sticky;
    top: 12px;
  }

  @media (min-width: 851px) {
    aside { max-height: calc(100dvh - 24px); overflow-y: auto; }
    .total { position: sticky; bottom: -20px; padding: 10px 0; background: var(--panel); border-top: 1px solid var(--line); }
  }
  .slot, .pick { display: flex; align-items: center; gap: 10px; }
  .total { margin-top: 14px; }
  p { color: var(--muted); font-size: 13px; margin: 6px 0 14px; }
  button { background: none; border: 0; color: var(--gold); padding: 5px; }
  button:disabled { color: var(--muted); cursor: default; }
  button:hover:enabled { color: var(--hover); }
  .remove:enabled:hover { color: var(--loss); }
  .slot-description { --description-size: 13px; --description-margin: 0; flex-basis: 100%; padding: 0 12px 12px; overflow-wrap: anywhere; }
  .slot {
    flex-wrap: wrap;
    row-gap: 0;
    background: var(--inset);
    margin-top: 9px;
    border: 1px solid var(--line);
    border-radius: 8px;
    position: relative;
  }

  .selected, .slot:hover {
    border-color: var(--accent);
  }

  .pick.filled, .pick[aria-pressed=true] { color: var(--trait); }

  .pick {
    min-width: 0;
    overflow-wrap: anywhere;
    text-align: left;
    color: inherit;
    flex: 1;
    padding: 12px;
    min-height: 70px;
  }

  .number {
    color: var(--accent);
    margin-right: 6px;
    font: 18px var(--font-heading);
  }

  .remove, .plus {
    padding: 10px 14px;
    font-size: 20px;
  }

  .plus {
    position: absolute;
    right: 0;
    pointer-events: none;
    color: var(--muted);
  }

  @media (max-width: 850px) {
    aside { position: static; }
  }
</style>
