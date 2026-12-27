import { slots, traits, type Build } from './library'

export const plannerPath = '/class-planner'
export const buildPrefix = plannerPath + '/v1.'
const byCode = new Map(traits.map(trait => [BigInt(trait.id).toString(36), trait]))

// Preserve gaps between equipped slots. Omit only trailing empty slots.
export function buildHash(build: Build) {
  const tokens = build.map(trait => trait ? BigInt(trait.id).toString(36) : '0')
  while (tokens.at(-1) === '0') tokens.pop()
  return '#' + (tokens.length ? buildPrefix + tokens.join('.') : plannerPath)
}

export function readBuild(hash: string): Build | null {
  const path = hash.replace(/^#/, '').split('?')[0].replace(/\/+$/, '')
  const build: Build = slots.map(() => null)
  if (!path || path === plannerPath) return build
  if (!path.startsWith(buildPrefix)) return null

  const tokens = path.slice(buildPrefix.length).split('.')
  if (tokens.length > slots.length) return null
  for (const [index, code] of tokens.entries()) {
    if (code === '0') continue
    const trait = byCode.get(code)
    if (!trait || trait.category !== slots[index] || build.includes(trait)) return null
    build[index] = trait
  }
  return build
}
