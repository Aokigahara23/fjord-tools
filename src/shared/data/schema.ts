// Game snapshot contract. Paths are relative to the owning game object.
export type Guid = `${bigint}`
export type Id = Guid | `concept:${string}`
type Quantity = {
  raw: string
  encoding: 'integer' | 'fixed16' | 'unknown'
  unit: 'seconds' | 'ratio' | 'stacks' | 'points' | 'unknown'
}
type RecordSource = {
  path: string
  type: string
  asset?: string | null
  refs?: {path: string; target: Guid}[]
  raw?: Record<string, unknown>
  values?: Record<string, Quantity>
}
export type Condition = RecordSource & {
  scope: 'owner' | 'source' | 'target' | 'event' | 'recipient'
  invert: boolean
  ref?: Id
  operator?: string
  children?: Condition[]
}
type Action = RecordSource & {
  op: 'grant' | 'remove' | 'stage' | 'call' | 'modify' | 'scaleBy' | 'damage' | 'other'
  ref?: Id
  recipient?: string
  provider?: string
  conditions?: Condition[]
  branches?: Branch[]
}
export type Branch = {
  path: string
  event?: RecordSource & { source?: string, target?: string }
  conditions?: Condition[]
  actions: Action[]
}
type Display = {
  name: string
  template: string
  parts?: { text: string, ref?: Id }[]
  keywords?: { mode: 'append' | 'override', refs: Id[] }[]
  icon?: string
  portrait?: string
  color?: string
}
type Base = {
  kind: 'modifier' | 'table' | 'skill' | 'effect' | 'stat' | 'mechanic' | 'other'
  display?: Display
  source?: RecordSource
  conditions?: Condition[]
  branches: Branch[]
}
type Trait = Omit<Base, 'kind'> & {
  kind: 'trait'
  display: Display
  category: string
  cost: number
  tier: number | null
  modifier: Guid
}
export type Entity = Base | Trait
export type Database = {
  styles?: Record<string, string>
  statIcons?: Record<string, string>
  version: 1
  build: string
  factions: { id: Id, display: Display, classes: {
    id: Id, display: Display, slots: Guid[]
  }[] }[]
  entities: Partial<Record<Id, Entity>>
  unresolved: { owner: Guid, path: string, target: Guid }[]
}

type Step = { owner: Id, branch: Branch, action: Action }

// Enumerate structural paths only. A shared table may have many callers.
export function* paths(entities: Database['entities'], root: Id): Generator<Step[]> {
  const active = new Set<Id>()
  function* visit(id: Id, prefix: Step[]): Generator<Step[]> {
    const node = entities[id]
    if (!node || active.has(id)) return
    active.add(id)
    if (node.kind === 'trait') yield* visit(node.modifier, prefix)
    yield* walk(id, node.branches, prefix)
    active.delete(id)
  }
  function* walk(owner: Id, branches: Branch[], prefix: Step[]): Generator<Step[]> {
    for (const branch of branches) {
      for (const action of branch.actions) {
        const path = [...prefix, { owner, branch, action }]
        yield path
        if (action.branches) yield* walk(owner, action.branches, path)
        if (action.ref && ['grant', 'stage', 'call'].includes(action.op)) {
          yield* visit(action.ref, path)
        }
      }
    }
  }
  yield* visit(root, [])
}
