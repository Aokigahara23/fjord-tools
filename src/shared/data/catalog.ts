import source from './game.yaml?raw'

type Entry = { name: string; description: string }
type Row = {
  category: string
  tier: string
  cost: string
  description: string
  tags?: string
  keywords?: string
}
type Catalog = {
  effects: Record<string, Entry>
  skills: Record<string, Entry>
  traits: Record<string, Record<string, Row>>
}

// The catalog uses only nested YAML mappings and single-line scalar values.
interface Mapping { [key: string]: Mapping | string }
function readMappings(text: string) {
  const root: Mapping = Object.create(null)
  const stack = [root]
  for (const [i, line] of text.split(/\r?\n/).entries()) {
    if (!line.trim() || line.trim().startsWith('#')) continue
    const match = /^( *)([\w][\w '’-]*):(?: +(.+))?$/.exec(line.replace(/\s+$/, ''))
    const level = match ? match[1].length / 2 : -1
    const parent = stack[level]
    if (!match || !parent || match[2] in parent) throw Error('Invalid or duplicate key at game.yaml:' + (i + 1))
    const [, , key, value] = match
    stack.length = level + 1
    if (value === undefined) {
      const child: Mapping = Object.create(null)
      parent[key] = child
      stack.push(child)
    } else {
      parent[key] = value.startsWith('"') ? JSON.parse(value) : value
    }
  }
  return root as unknown as Catalog
}

export function loadCatalog(text: string) {
  const { effects, skills, traits } = readMappings(text)
  const entries = new Map<string, Entry>()
  for (const group of [effects, skills]) {
    for (const [id, entry] of Object.entries(group)) {
      if (entries.has(id) || !entry.name || !entry.description) throw Error('Invalid effect or skill: ' + id)
      entries.set(id, entry)
    }
  }

  function expand(value: string, links: Set<string>) {
    return value.replace(/\{([^{}]+)\}/g, (_, id: string) => {
      const entry = entries.get(id)
      if (!entry) throw Error('Unknown effect or skill: ' + id)
      links.add(id)
      return entry.name
    })
  }
  const descriptions = new Map<string, { entry: Entry; links: Set<string> }>()
  for (const [id, entry] of entries) {
    const links = new Set<string>()
    const description = expand(entry.description, links)
    descriptions.set(id, { entry: { name: entry.name, description }, links })
  }

  const result = []
  for (const [origin, group] of Object.entries(traits)) {
    for (const [name, row] of Object.entries(group)) {
      if (!/^[1-4]$/.test(row.tier) || !/^\d+$/.test(row.cost)) throw Error('Invalid tier or cost: ' + name)
      const links = new Set<string>()
      if (!row.description?.trim()) throw Error('Missing description: ' + name)
      const summaryParts = row.description.split(/(\{[^{}]+\}s?)/).filter(Boolean).map(part => ({
        text: expand(part, links),
        effect: part.startsWith('{') && part.slice(1, part.indexOf('}')) in effects,
      }))
      const summary = summaryParts.map(part => part.text).join('')
      const tags = expand(row.tags ?? '', links).split(' ').filter(Boolean)
      const related: Entry[] = []
      // Set iteration includes newly discovered references and visits each ID once.
      for (const id of links) {
        const definition = descriptions.get(id)!
        related.push(definition.entry)
        definition.links.forEach(link => links.add(link))
      }
      const terms = [row.keywords, ...tags, ...related.map(e => e.name + ' ' + e.description)].join(' ').toLowerCase()
      result.push({
        name, origin, category: row.category,
        tier: Number(row.tier), cost: Number(row.cost),
        summary, summaryParts, tags, related, terms,
      })
    }
  }
  return result
}

export const catalog = loadCatalog(source)
