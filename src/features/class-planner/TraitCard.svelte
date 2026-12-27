<script lang="ts">
  import ClassIcon from '../../shared/components/ClassIcon.svelte'
  import type { Snippet } from 'svelte'
  import GameText from './GameText.svelte'
  import { asset, classIcons, effects, type Trait } from './library'

  let { trait, used, full, replacing, equip, description }: {
    trait: Trait
    used: boolean
    full: boolean
    replacing: boolean
    equip: (trait: Trait) => void
    description: Snippet<[Trait]>
  } = $props()
</script>

<article class="planner-panel" data-type={trait.category}>
  <div>
    <div class="trait-heading">
      <ClassIcon origin={trait.origin} icon={asset(classIcons[trait.origin])} />
      <div>
        <small class="planner-category">{trait.category} · {trait.origin}</small>
        <h3>{trait.name}</h3>
      </div>
    </div>
    {@render description(trait)}
    {#if trait.related.length}
      <div class="related">
        {#each trait.related as ref}
          <GameText parts={[{ref, text: effects[ref].name}]} />
        {/each}
      </div>
    {/if}
    <span>{trait.cost} insight</span>
  </div>
  <button
    class="add"
    disabled={full}
    onclick={() => equip(trait)}
    aria-label="{replacing ? 'Replace with' : 'Add'} {trait.name}">
    {used ? 'Equipped' : full ? 'Slots full' : replacing ? 'Replace' : '+ Add'}
  </button>
</article>

<style>
  article, .trait-heading { display: flex; align-items: center; gap: 10px; }
  article {
    justify-content: space-between;
    content-visibility: auto;
    contain-intrinsic-size: auto 150px;
    margin-top: 10px;
    border-left: 3px solid var(--accent);
  }
  article > div { min-width: 0; overflow-wrap: anywhere; }
  span { color: var(--muted); font-size: 13px; }
  h3 { color: var(--trait); font: 21px var(--font-heading); margin: 4px 0 0; }
  .related { display: flex; flex-wrap: wrap; gap: 6px 12px; font-size: 13px; margin: 6px 0 10px; }
  .add {
    min-width: 90px;
    font-size: 14px;
    background: var(--control);
    color: var(--gold);
    border: 1px solid var(--border);
    border-radius: 7px;
    padding: 10px 14px;
  }
  .add:disabled { color: var(--muted); cursor: default; }
  .add:enabled:hover { background: var(--gold); color: var(--on-gold); border-color: var(--gold); }
  @media (max-width: 480px) {
    article { flex-direction: column; align-items: stretch; }
  }
</style>
