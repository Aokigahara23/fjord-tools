<script lang="ts">
  import TraitDescription from './TraitDescription.svelte'
  import ClassIcon from '../../shared/components/ClassIcon.svelte'
  import PageHeader from '../../shared/components/PageHeader.svelte'
  import { categories, destination, filterTraits, slots, traits, type Build, type Category, type Trait } from './planner'

  const classes = [...new Set(traits.map(t => t.origin))]
  let build = $state<Build>(slots.map(() => null))
  let target = $state<number | null>(null)
  let query = $state('')
  let category = $state<Category | ''>('')
  let origin = $state('')
  let active = $derived(target === null ? category : slots[target])
  const filters: (Category | '')[] = ['', ...categories]
  let replacing = $derived(target !== null && build[target] !== null)
  let insight = $derived(build.reduce((sum, trait) => sum + (trait?.cost ?? 0), 0))
  let results = $derived(filterTraits(query, active, origin))
  let count = $derived(build.filter(Boolean).length)
  let rows = $derived(results.map(trait => ({
    trait,
    used: build.some(t => t?.name === trait.name),
    full: destination(build, trait, target) < 0,
  })))
  let search: HTMLInputElement

  function selectSlot(i: number) {
    target = target === i ? null : i
    if (target !== null) {
      search.focus({ preventScroll: true })
      search.select()
      document.getElementById('catalog')?.scrollIntoView({ block: 'start' })
    }
  }

  function equip(trait: Trait) {
    const index = destination(build, trait, target)
    if (index < 0) return
    build[index] = trait
    target = null
  }

  function clearBuild() {
    build = slots.map(() => null)
    target = null
  }

  function selectCategory(type: Category | '') {
    category = type
    target = null
  }

  function resetFilters() {
    query = ''
    origin = ''
    category = ''
    target = null
  }
</script>

<PageHeader title="Class Planner" />
<div class="planner">
  <aside>
    <div class="row"><h2>Your traits</h2><span aria-live="polite">{count} / {slots.length}</span></div>
    <p>Choose a slot to fill or replace it.</p>
    {#each build as trait, i}
      <div class={['slot', { selected: target === i }]} data-type={slots[i]}>
        <button class="pick" aria-pressed={target === i} onclick={() => selectSlot(i)}>
          {#if trait}<ClassIcon origin={trait.origin} size={26} />{/if}
          <span class="number">0{i + 1}</span>
          <span><small>{slots[i]}</small>{trait?.name ?? 'Empty slot'}</span>
        </button>
        {#if trait}
          <button class="remove" aria-label="Remove {trait.name}" onclick={() => build[i] = null}>×</button>
        {:else}
          <span class="plus">+</span>
        {/if}
      </div>
    {/each}
    <div class="row total">
      <span>{insight.toLocaleString('en-US')} insight</span>
      <button disabled={!count} onclick={clearBuild}>Clear all</button>
    </div>
  </aside>

  <section id="catalog">
    <div class="filters">
      <div class="row"><h2>Trait library</h2><span aria-live="polite">{results.length} traits</span></div>
      <div class="fields">
        <input
          bind:this={search}
          type="search"
          bind:value={query}
          aria-label="Search by name or effect"
          placeholder="Search by name or effect…"
        />
        <select bind:value={origin} aria-label="Class">
          <option value="">All classes</option>
          {#each classes as name}<option>{name}</option>{/each}
        </select>
        <button type="button" onclick={resetFilters}>Reset filters</button>
      </div>
      <div class="chips">
        {#each filters as type}
          <button aria-pressed={active === type} onclick={() => selectCategory(type)}>{type || 'All'}</button>
        {/each}
      </div>
      {#if target !== null}
        <div class="row notice">Slot 0{target + 1} · {build[target]?.name ?? slots[target]} <button onclick={() => target = null}>Cancel ×</button></div>
      {/if}
    </div>
    {#each rows as { trait, used, full } (trait.name)}
      <article data-type={trait.category}>
        <div>
          <div class="trait-heading">
            <ClassIcon origin={trait.origin} />
            <div>
              <small>{trait.category} · {trait.origin} · Tier {trait.tier}</small>
              <h3>{trait.name}</h3>
            </div>
          </div>
          <TraitDescription {trait} />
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
    {:else}
      <p>No matching traits.</p>
    {/each}
    <p>Experimental 36880 · Augment → Ascension</p>
  </section>
</div>

<style>
  #catalog {
    scroll-margin-top: 12px;
  }

  .planner {
    display: grid;
    grid-template-columns: 320px minmax(0, 1fr);
    gap: 32px;
    align-items: start;
  }

  aside, article, .filters {
    border: 1px solid var(--line);
    background: var(--panel);
    border-radius: 12px;
    padding: 20px;
  }

  aside {
    position: sticky;
    top: 12px;
  }

  .filters {
    position: sticky;
    top: 12px;
    z-index: 1;
  }

  .trait-heading, .row, article, .fields, .chips, .slot, .pick {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .row, article {
    justify-content: space-between;
  }

  h2, h3 {
    font: 24px var(--font-heading);
    margin: 0;
  }

  h3 {
    font-size: 21px;
    margin-top: 4px;
  }

  p, .row, article span {
    color: var(--muted);
    font-size: 13px;
  }

  h2 {
    color: var(--text);
  }

  p {
    margin: 6px 0 14px;
  }

  button {
    background: none;
    border: 0;
    color: var(--gold);
    padding: 5px;
  }

  button:disabled {
    color: var(--muted);
    cursor: default;
  }

  button:hover:enabled {
    color: var(--hover);
  }

  [data-type="Offensive"] {
    --accent: var(--offensive) ;
  }

  [data-type="Defensive"] {
    --accent: var(--defensive) ;
  }

  [data-type="Utility"] {
    --accent: var(--utility) ;
  }

  [data-type="Ascension"] {
    --accent: var(--ascension) ;
  }

  small {
    display: block;
    font-size: 11px;
    letter-spacing: 1.2px;
    text-transform: uppercase;
    color: var(--accent);
  }

  .slot {
    background: var(--inset);
    margin-top: 9px;
    border: 1px solid var(--line);
    border-radius: 8px;
    position: relative;
  }

  .selected, .slot:hover {
    border-color: var(--accent);
  }

  .pick {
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

  .total, .fields, .chips, .notice {
    margin-top: 14px;
  }

  .fields, .chips {
    flex-wrap: wrap;
  }

  input, select, .chips button, .add {
    background: var(--control);
    border: 1px solid var(--border);
    padding: 10px 14px;
    border-radius: 7px;
  }

  input {
    flex: 1;
    min-width: 155px;
  }

  .chips button {
    font-size: 13px;
    padding: 6px 12px;
    color: var(--muted);
  }

  .chips button[aria-pressed=true], .add:enabled:hover {
    background: var(--gold);
    color: var(--on-gold);
    border-color: var(--gold);
  }

  article {
    margin-top: 10px;
    border-left: 3px solid var(--accent);
  }

  article > div {
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .add {
    min-width: 90px;
    font-size: 14px;
  }

  .notice {
    color: var(--gold);
  }

  @media (max-width: 850px) {
    .planner {
      grid-template-columns: 1fr;
      gap: 20px;
    }

    aside {
      position: static;
    }

    aside, article, .filters {
      padding: 14px;
    }

    .chips {
      gap: 5px;
    }

    .chips button {
      padding: 6px 8px;
    }

    select {
      flex-grow: 1;
    }
  }

  @media (max-width: 480px) {
    article {
      flex-direction: column;
      align-items: stretch;
    }
  }

  @media (max-height: 700px) {
    aside {
      position: static;
    }
  }

  @media (max-height: 500px) {
    .filters {
      position: static;
    }
  }
</style>
