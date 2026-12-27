<script lang="ts">
  import './planner.css'
  import { buildHash, readBuild } from './buildLink'
  import BuildPanel from './BuildPanel.svelte'
  import TraitCard from './TraitCard.svelte'
  import FilterDialog from './FilterDialog.svelte'
  import GameText from './GameText.svelte'
  import PageHeader from '../../shared/components/PageHeader.svelte'
  import {
    categories, classes, destination, filterTraits, matchesFilters, options, slots,
    type Build, type Category, type Trait,
  } from './library'

  let origin = $state('')
  let dialog: FilterDialog
  let selected = $state<string[]>([])
  let matchAll = $state(false)
  let chosen = $derived(options.filter(o => selected.includes(o.id)))

  const initial = readBuild(location.hash)
  let build = $state.raw<Build>(initial ?? slots.map(() => null))
  let invalidLink = $state(initial === null)
  let target = $state<number | null>(null)
  let query = $state('')
  let category = $state<Category | ''>('')
  let active = $derived(target === null ? category : slots[target])
  let candidates = $derived(filterTraits(query, active, [], false, origin))
  const filters: (Category | '')[] = ['', ...categories]
  let replacing = $derived(target !== null && build[target] !== null)
  let results = $derived(candidates.filter(trait => matchesFilters(trait, selected, matchAll)))
  let rows = $derived(results.map(trait => ({
    trait,
    used: build.some(t => t?.id === trait.id),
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

  function restoreBuild() {
    const restored = readBuild(location.hash)
    invalidLink = restored === null
    build = restored ?? slots.map(() => null)
    target = null
  }

  function updateBuild(next: Build) {
    build = next
    invalidLink = false
    history.replaceState(history.state, '', buildHash(next))
  }

  function equip(trait: Trait) {
    const index = destination(build, trait, target)
    if (index < 0) return
    updateBuild(build.map((t, i) => i === index ? trait : t))
    target = null
  }

  function remove(index: number) {
    updateBuild(build.map((trait, i) => i === index ? null : trait))
  }

  function clearBuild() {
    updateBuild(slots.map(() => null))
    target = null
  }

  function selectCategory(type: Category | '') {
    category = type
    target = null
  }

  function resetFilters() {
    query = ''
    origin = ''
    selected = []
    matchAll = false
    category = ''
    target = null
  }
</script>

{#snippet description(trait: Trait)}
  <div class="description"><GameText parts={trait.parts} /></div>
  {#if trait.partial}<p class="partial">Some game values are unavailable.</p>{/if}
{/snippet}

<svelte:window onhashchange={restoreBuild} />

<PageHeader title="Class Planner" />
{#if invalidLink}
  <p role="alert">This build link is invalid or contains unavailable traits. <button onclick={clearBuild}>Start fresh</button></p>
{/if}
<FilterDialog bind:this={dialog} bind:selected bind:matchAll {candidates} />
<div class="planner">
  <BuildPanel {build} {target} {selectSlot} {remove} {clearBuild} {description} />

  <section id="catalog">
    <div class="filters planner-panel">
      <div class="planner-row"><h2>Trait library</h2><span aria-live="polite">{results.length} {results.length === 1 ? 'trait' : 'traits'}</span></div>
      <div class="fields">
        <input
          bind:this={search}
          type="search"
          bind:value={query}
          aria-label="Search traits, classes, effects or mechanics"
          placeholder="Search traits, classes, effects or mechanics…"
        />
        <select bind:value={origin} aria-label="Class">
          <option value="">All classes</option>
          {#each classes as name}<option value={name}>{name}</option>{/each}
        </select>
        <button class="toggle" aria-haspopup="dialog" onclick={() => dialog.show()}>
          Filters{selected.length ? ' (' + selected.length + ')' : ''}
        </button>
        <button type="button" onclick={resetFilters}>Reset filters</button>
      </div>
      <div class="chips">
        {#each filters as type}
          <button aria-pressed={active === type} onclick={() => selectCategory(type)}>{type || 'All'}</button>
        {/each}
      </div>
      {#if chosen.length}
        <div class="chips chosen">
          {#if chosen.length > 1}
            <select aria-label="Match selected filters" bind:value={matchAll}>
              <option value={false}>Match any</option>
              <option value={true}>Match all</option>
            </select>
          {/if}
          {#each chosen as option (option.id)}
            <button aria-label="Remove filter {option.name}" onclick={() => selected = selected.filter(id => id !== option.id)}>{option.group} · {option.name} ×</button>
          {/each}
        </div>
      {/if}
      {#if target !== null}
        <div class="planner-row notice">Slot 0{target + 1} · {build[target]?.name ?? slots[target]} <button onclick={() => target = null}>Cancel ×</button></div>
      {/if}
    </div>
    {#each rows as { trait, used, full } (trait.id)}
      <TraitCard {trait} {used} {full} {replacing} {equip} {description} />
    {:else}
      <p>No matching traits.</p>
    {/each}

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

  .filters {
    position: sticky;
    top: 12px;
    z-index: 1;
    max-height: 60dvh;
    overflow-y: auto;
  }

  .description { color: var(--wicked-physical); white-space: pre-line; font-size: var(--description-size, 14px); margin: var(--description-margin, 8px 0); }
  .partial { font-style: italic; }
  .chosen button {
    color: var(--gold);
    border-color: var(--gold);
  }

  .chosen select {
    font-size: 13px;
    padding: 6px;
  }

  .fields, .chips {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  p { color: var(--muted); font-size: 13px; margin: 6px 0 14px; }

  button {
    background: none;
    border: 0;
    color: var(--gold);
    padding: 5px;
  }

  button:hover:enabled {
    color: var(--hover);
  }

  .fields, .chips, .notice {
    margin-top: 14px;
  }

  .fields, .chips {
    flex-wrap: wrap;
  }

  input, select, .toggle, .chips button {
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

  input:hover, select:hover, .toggle:hover, .chips button:enabled:hover {
    border-color: var(--hover);
  }

  .chips button[aria-pressed=true]:enabled {
    background: var(--gold);
    color: var(--on-gold);
    border-color: var(--gold);
  }

  .notice {
    color: var(--gold);
  }

  @media (max-width: 850px) {
    .planner {
      grid-template-columns: minmax(0, 1fr);
      gap: 20px;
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

  @media (max-height: 500px) {
    .filters {
      max-height: none;
      position: static;
    }
  }
</style>
