<script lang="ts">
  import { schoolGroup, schoolIcon, schools } from './library/schools'
  import { asset, matchesFilters, options, normalize, type Trait } from './library'
  let { selected = $bindable(), matchAll = $bindable(), candidates }: {
    selected: string[]; matchAll: boolean; candidates: Trait[]
  } = $props()
  let dialog: HTMLDialogElement
  let query = $state('')
  let draft = $state<string[]>([])
  let all = $state(false)
  const groups = [schoolGroup, 'Effects', 'Stats', 'Mechanics', 'Grants', 'Removes', 'Requires', 'Requires absence', 'Scales with', 'Unlocks']
  let session = $state(0)
  function matches(group: string, name: string) {
    const terms = group === schoolGroup ? schools.find(s => s.name === name)?.terms : ''
    return normalize([group, name, terms].join(' ')).includes(normalize(query))
  }
  let counts = $derived.by(() => {
    const map = new Map<string, number>()
    for (const t of candidates) for (const id of t.filters) map.set(id, (map.get(id) ?? 0) + 1)
    return map
  })
  let sections = $derived(groups.map(group => ({group, items: options.filter(o =>
    o.group === group && (counts.has(o.id) || draft.includes(o.id))
    && matches(group, o.name))})).filter(s => s.items.length))
  let total = $derived(candidates.filter(t => matchesFilters(t, draft, all)).length)

  function toggle(id: string) {
    draft = draft.includes(id) ? draft.filter(x => x !== id) : [...draft, id]
  }
  export function show() {
    draft = [...selected]
    all = matchAll
    query = ''
    session++
    dialog.showModal()
    dialog.querySelector('.scroll')?.scrollTo(0, 0)
    dialog.querySelector('input')?.focus()
  }
  function apply() {
    selected = [...draft]
    matchAll = all
    dialog.close()
  }
</script>

<dialog bind:this={dialog} aria-labelledby="filters-title" onclick={event => {
  if (event.target === dialog) dialog.close()
}}>
  <div class="body">
    <header>
      <div class="row"><h2 id="filters-title">Filter traits</h2><button class="close" aria-label="Close filters" onclick={() => dialog.close()}>×</button></div>
      <div class="row">
        <input type="search" bind:value={query} aria-label="Find a filter" placeholder="Find an effect, stat or mechanic…" />
        <select bind:value={all} aria-label="Combine filters">
          <option value={false}>Match any</option><option value={true}>Match all</option>
        </select>
      </div>
      {#if draft.length}
        <div class="picked">
          {#each draft as id (id)}<button onclick={() => toggle(id)}>{id.replace(':', ' · ')} ×</button>{/each}
        </div>
      {/if}
    </header>
    <div class="scroll">
      {#key session + ':' + !!query}
        {#each sections as {group, items} (group)}
          <details open={group === schoolGroup || !!query}>
            <summary>{group} <span>{items.length}</span></summary>
            <div class="grid">
              {#each items as item (item.id)}
                <button aria-pressed={draft.includes(item.id)} onclick={() => toggle(item.id)}>
                  {#if group === schoolGroup}
                    <i aria-hidden="true" style:color={'var(--wicked-' + item.name.toLowerCase() + ')'}
                      style:mask-image={'url("' + asset(schoolIcon(item.name)) + '")'}></i>
                  {/if}
                  {item.name} <span>{counts.get(item.id) ?? 0}</span>
                </button>
              {/each}
            </div>
          </details>
        {:else}
          <p>No matching filters.</p>
        {/each}
      {/key}
    </div>
    <footer class="row">
      <button onclick={() => {draft = []; query = ''; all = false}}>Clear filters</button>
      <button class="cancel" onclick={() => dialog.close()}>Cancel</button>
      <button class="apply" onclick={apply}>Show {total} {total === 1 ? 'trait' : 'traits'}</button>
    </footer>
  </div>
</dialog>

<style>
  :global(body:has(dialog[open])) { overflow: hidden; }
  dialog { width: min(680px, 96vw); max-width: none; max-height: 92dvh; padding: 0;
    border-radius: 14px; border: 1px solid var(--border); background: var(--panel); color: var(--text); }
  dialog::backdrop { background: #060d10bd; backdrop-filter: blur(4px); }
  .body { display: flex; flex-direction: column; max-height: 91dvh; }
  header, footer { padding: 16px 22px; }
  .row, .grid button { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  h2 { font: 26px var(--font-heading); margin: 0; }
  .row + .row, .picked { margin-top: 12px; }
  button, input, select { font-size: 14px; border-radius: 7px; padding: 10px 12px; border: 1px solid var(--border); background: var(--control); }
  input { flex: 1; min-width: 0; }
  button { color: var(--gold); }
  .close, footer button:not(.apply) { border: 0; background: none; padding: 4px; }
  .close { font-size: 25px; line-height: 1; }
  .scroll { padding: 0 22px; overflow-y: auto; overscroll-behavior: contain; }
  details, footer { border-top: 1px solid var(--line); }
  summary { padding: 13px 0; cursor: pointer; color: var(--text); }
  span { float: right; color: var(--muted); font-size: 13px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit,minmax(min(180px,100%),1fr)); gap: 6px; padding-bottom: 14px; }
  .grid i { width: 22px; height: 22px; flex: none; background: currentColor;
    mask: center / contain no-repeat; mask-mode: luminance; }
  .grid button span { margin-left: auto; }
  .grid button { text-align: left; color: var(--muted); }
  .picked { display: flex; flex-wrap: wrap; gap: 6px; max-height: 14dvh; overflow-y: auto; }
  .picked button { font-size: 12px; padding: 5px 9px; }
  .grid [aria-pressed=true], button:hover { color: var(--gold); border-color: var(--gold); }
  .grid [aria-pressed=true] { background: #e3c18a19; }
  .cancel { margin-left: auto; }
  .apply { background: var(--gold); border-color: var(--gold); color: var(--on-gold); font-weight: 600; }
  .apply:hover { color: var(--on-gold); background: var(--text); }
  @media(max-width: 520px) {
    header, footer { padding: 12px; }
    .scroll { padding: 0 12px; }
    .grid { grid-template-columns: repeat(2, minmax(0,1fr)); }
    button, input, select { padding: 9px 7px; font-size: 13px; }
  }
</style>
