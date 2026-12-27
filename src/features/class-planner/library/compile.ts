import { paths, type Condition, type Database, type Entity, type Id } from '../../../shared/data/schema'
import { damageCodes, schoolGroup, schoolIcon, schools } from './schools'
import { parse, resolve } from './text'
import { categories, normalize, type Description, type Library, type Option, type Trait } from './types'

const compare = (a: string, b: string) => a.localeCompare(b, 'en')
function label(value: string) {
  return value.replace(/([a-z])([A-Z])/g, '$1 $2')
}
function mechanic(text: string) {
  const base = text.trim().toLowerCase()
  if (base === 'being hit') return 'Being hit'
  if (base.startsWith('critical hit')) return 'Critical Hit'
  const single = base.replace(/ hits?$/, '').replace(/(attack|dodge|spell|skill|action|backstab|attempt|blink)s$/, '$1')
  return ({ parries: 'Parry', blocking: 'Block', dodging: 'Dodge' } as Record<string, string>)[single]
    ?? single.replace(/\b\w/g, x => x.toUpperCase())
}

function withCascadeGrants(data: Database) {
  const entities = { ...data.entities }
  // Pulse cascades store status payloads under Events instead of Modifiers.
  for (const [id, entity] of Object.entries(entities)) {
    if (entity?.source?.type !== 'CascadeStaticData' || entity.branches.length) continue
    const copy = { ...entity, branches: [...entity.branches] }
    entities[id as Id] = copy
    for (const { path, target } of entity.source.refs ?? []) {
      if (!path.endsWith('.ModifierRef')) continue
      const keys = path.slice(0, -'.ModifierRef'.length).split(/[.[\]]+/).filter(Boolean)
      let body: unknown = entity.source.raw
      let parent: unknown
      for (const key of keys) {
        parent = body
        body = (body as Record<string, unknown>)[key]
      }
      if (!Array.isArray(parent) || parent[0]?.type !== 'StatusPayload') continue
      copy.branches.push({ path, actions: [{ op: 'grant', type: 'StatusPayload', path, ref: target,
        raw: { StackAmount: parent[1].StackAmount } }] })
    }
  }
  return entities
}

export function compile(data: Database): Library {
  if (data.version !== 1) throw Error('Unsupported game-data schema ' + data.version)
  const entities = withCascadeGrants(data)
  const colors = Object.fromEntries(Object.entries(data.styles ?? {}).map(([key, tag]) =>
    [key, tag.match(/#[a-f0-9]{6}/i)?.[0] ?? '']))
  const effects: Record<string, Description> = {}
  const options = new Map<string, Option>()
  const traits: Trait[] = []
  const classIcons: Record<string, string> = {}
  const classes = data.factions.flatMap(f => f.classes).sort((a,b) => compare(a.display.name, b.display.name))
  const roots = new Set<Id>()
  const roster = classes.map(({ display, slots }) => {
    const origin = display.name
    if (!display.icon) throw Error('Missing class icon for ' + origin)
    classIcons[origin] = display.icon
    const entries = slots.map(id => {
      const node = entities[id]
      if (node?.kind !== 'trait') throw Error('Missing trait ' + id)
      roots.add(node.modifier)
      return { id, node }
    })
    return { origin, entries }
  })

  // Resolve labels locally. Keyword overrides have priority over other paths to the same name.
  function neighbors(node: Entity) {
    const ids = new Set<Id>(node.display?.keywords?.flatMap(k => k.refs) ?? [])
    const queue = [node]
    const seen = new Set([node])
    for (const current of queue) {
      for (const {target, path} of current.source?.refs ?? []) {
        const child = entities[target]
        if (!child || seen.has(child)) continue
        seen.add(child)
        ids.add(target)
        if (!child.display?.name && !/RefToCheck|Keywords/.test(path)) queue.push(child)
      }
    }
    return [...ids].filter(id => entities[id])
  }

  const labels = new Map(Object.entries(entities).map(([id, v]) => [id, v?.display?.name ?? '']))
  for (const [id, node] of Object.entries(entities)) {
    if (!node?.display?.name || node.kind === 'trait') continue
    const links = new Map<string, string>()
    const ids = neighbors(node)
    for (const target of ids) {
      const display = entities[target]?.display
      if (!display?.template || target === id || roots.has(target)) continue
      const key = display.name.toLowerCase()
      if (!links.has(key)) links.set(key, target)
    }
    const { text, partial } = resolve(node, ids.map(k => entities[k]!), labels)
    effects[id] = { name: node.display.name, icon: node.display.icon, partial,
      parts: parse(text, colors, data.statIcons ?? {}, links) }
  }
  for (const { origin, entries } of roster) {
    for (const { id, node } of entries) {
      const category = categories.find(c => c === (node.category === 'Augment' ? 'Ascension' : node.category))
      if (!category) throw Error('Unknown category ' + node.category)
      const root = node.modifier
      const description = effects[root]
      if (!description) throw Error('Missing modifier description for trait ' + id)
      const filters = new Set<string>()
      const related = new Set<string>()
      const search = [origin, category, description.name]
      function add(group: string, name: string) {
        const key = group + ':' + name
        if (!name || filters.has(key)) return
        filters.add(key)
        search.push(name)
        const option = options.get(key) ?? { id: key, name, group, count: 0 }
        option.count++
        options.set(key, option)
      }
      function relate(target: Id, role?: string) {
        const entry = effects[target]
        if (target === root || !entry?.parts.length || roots.has(target)) return
        if (/ Active A$| Stack$| Modifier$| Timer$| Cooldown$/.test(entry.name)) return
        related.add(target)
        add('Effects', entry.name)
        if (role) add(role, entry.name)
      }
      function checks(list: Condition[] = [], inverted = false) {
        for (const c of list) {
          const negative = inverted !== c.invert
          if (c.ref) relate(c.ref, negative ? 'Requires absence' : 'Requires')
          checks(c.children, negative)
        }
      }
      const codes = new Set<number>()
      const visited = new Set<Id>()
      for (const path of paths(entities, root)) {
        const { owner, branch, action } = path[path.length - 1]
        const local = !path.slice(0, -1).some(step => step.action.ref && entities[step.action.ref]?.display?.name)
        if (local && !visited.has(owner)) {
          visited.add(owner)
          checks(entities[owner]?.conditions)
          for (const ref of entities[owner]?.source?.refs ?? []) {
            if (ref.path.endsWith('.Projectile')) {
              for (const code of damageCodes(entities[ref.target])) if (code) codes.add(code)
            }
          }
        }
        if (local) { checks(branch.conditions); checks(action.conditions) }
        if (local && action.type === 'DamageSchoolOverrideModifier') codes.add(Number(action.raw?.DamageSchool))
        if (local && action.op === 'call' && action.ref) {
          for (const code of damageCodes(entities[action.ref])) if (code) codes.add(code)
        }
        if (action.ref) {
          const role = { grant: 'Grants', remove: 'Removes', stage: 'Unlocks', scaleBy: 'Scales with' }
          relate(action.ref, local || action.op === 'stage' ? role[action.op as keyof typeof role] : undefined)
        }
        if (action.type === 'StatModifier' && typeof action.raw?.stat === 'string') {
          add('Stats', label(action.raw.stat))
        }
        if (action.type === 'CustomDamageModifier' && (Number(action.raw?.TypeFlags) & 2)) add('Stats', 'Poise Damage')
      }
      for (const part of description.parts) if (part.ref) relate(part.ref as Id)
      for (const key of [root, ...related]) {
        const entry = effects[key]
        search.push(entry.parts.map(p => p.text).join(''))
        for (const part of entry.parts) {
          if (part.icon?.endsWith('/uiStatRetaliation.png')) add('Stats', 'Retaliation Damage')
          for (const school of schools) {
            if (part.style === 'Trait' + school.name || part.style === school.name || part.icon === schoolIcon(school.name)) {
              codes.add(school.code)
            }
          }
          if (part.style === 'TraitStat' && /^[a-z]/i.test(part.text.trim()) && !/twice as fast|^faster$/i.test(part.text)) {
            add('Stats', label(part.text.trim()).replace(/\b\w/g, x => x.toUpperCase()))
          }
          if (part.style === 'TraitAction' && part.text.trim()) {
            const term = mechanic(part.text)
            if (term.length > 2 && !/^(Hits?|Seconds?|\d)/.test(term)) add('Mechanics', term)
          }
        }
      }
      for (const school of schools) {
        if (codes.has(school.code) || filters.has('Stats:' + school.name + ' Damage')) {
          add(schoolGroup, school.name)
        }
      }
      const inline = new Set(description.parts.map(p => p.ref && effects[p.ref]?.name))
      const distinct = new Map<string, string>()
      for (const k of related) {
        const name = effects[k].name
        if (!inline.has(name) && !distinct.has(name)) distinct.set(name, k)
      }
      traits.push({ ...description, id, origin, category, cost: node.cost, filters: [...filters],
        related: [...distinct.values()], search: normalize(search.join(' ')) })
    }
  }
  for (const key of roots) delete effects[key]
  return { traits, effects, classIcons, options: [...options.values()].sort((a, b) => compare(a.name, b.name)) }
}
