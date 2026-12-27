import { describe, expect, it } from 'vitest'
import { classes, effects, options, traits, filterTraits, destination, slots, asset, classIcons, type Build } from './index'

const find = (name: string) => traits.find(t => t.name === name)!
const summary = (name: string) => find(name).parts.map(p => p.text).join('')

describe('generated class planner', () => {
  it('uses the entire class roster with resolvable class and tooltip assets', () => {
    expect(classes).toHaveLength(24)
    expect(new Set(traits.map(t => t.id)).size).toBe(384)
    for (const origin of classes) {
      expect(classIcons[origin]).toMatch(/^assets\/class-icons\//)
      expect(asset(classIcons[origin])).toBeTruthy()
      expect(filterTraits('', '', [], false, origin)).toHaveLength(16)
    }
    for (const entry of [...traits, ...Object.values(effects)]) {
      if (entry.icon) expect(asset(entry.icon)).toBeTruthy()
      for (const part of entry.parts) {
        expect(part.text).not.toMatch(/<\/?style|\{\d+\}|\[Stat/)
        if (part.icon) expect(asset(part.icon)).toBeTruthy()
        if (part.ref) expect(effects[part.ref]?.parts.length).toBeGreaterThan(0)
      }
    }
    expect(traits.every(t => t.parts.length > 0)).toBe(true)
  })

  it('resolves parameter positions per description', () => {
    expect(summary('Steady Cadence')).toBe('Attack hits grant 1 Aegis.')
    expect(summary('Smite the Fallen')).toContain('1 Aegis, 2')
    expect(summary('Tailwind')).toContain('Spells grant 3 Slipstream')
    expect(summary('Aegis Charge')).toContain('2 Aegis')
    expect(summary('Unbroken Watch')).toContain('15%')
    expect(summary('Wind Shear')).toContain('Aegis Strike')
  })

  it('keeps similarly named effects linked to their actual variant', () => {
    const aegis = find('Steady Cadence').parts.find(p => p.ref)!.ref!
    expect(effects[aegis].parts.find(p => p.text === 'Aegis Strike')?.ref).toBe('2545383621313331146')
    expect(find('Wind Shear').parts.find(p => p.text === 'Aegis Strike')?.ref).toBe('2677185794236059670')
    expect(find('Steady Cadence').filters).not.toContain('Removes:Aegis')
    expect(find('Steady Cadence').filters).toContain('Requires absence:Aegis Strike')
  })

  it('combines classes, nested text, category and direct operations', () => {
    expect(filterTraits('guardian 25% poise', 'Offensive', ['Grants:Aegis'])).toContain(find('Steady Cadence'))
    const both = ['Grants:Slipstream', 'Removes:Slipstream']
    expect(filterTraits('', '', both, true)).toContain(find('Tailwind'))
    expect(filterTraits('', '', both, true)).not.toContain(find('Windstep'))
    expect(filterTraits('', '', both, false)).toContain(find('Windstep'))
    expect(filterTraits('perfect dodge', '', [], false, 'Guardian')).toContain(find('Holy Step'))
    for (const o of options) expect(filterTraits('', '', [o.id])).toHaveLength(o.count)
  })

  it('distinguishes damage schools from stat bonuses and unrelated shockwaves', () => {
    const lightning = filterTraits('', '', ['Damage schools:Lightning'])
    for (const name of ['Divine Retribution', 'Stormborne', 'Insulated', 'Storm Infusion', 'Arc Step']) {
      expect(lightning).toContain(find(name))
    }
    for (const name of ['Groundbreaker', 'Hammerfall', 'Shield Doctrine']) {
      expect(lightning).not.toContain(find(name))
    }
    const divine = find('Divine Retribution')
    expect(divine.filters).toContain('Stats:Retaliation Damage')
    expect(divine.filters).not.toContain('Stats:Lightning Damage')
    expect(options.filter(o => o.group === 'Damage schools')).toHaveLength(6)
    expect(filterTraits('', '', ['Damage schools:Physical'])).toContain(find('Groundbreaker'))
  })

  it('checks slot category and prevents duplicate GUIDs', () => {
    const build: Build = slots.map(() => null)
    const trait = find('Steady Cadence')
    expect(destination(build, trait, 2)).toBe(-1)
    build[0] = trait
    expect(destination(build, {...trait, name: 'renamed'}, null)).toBe(-1)
    expect(destination(build, find('Smite the Fallen'), 0)).toBe(0)
  })
})

it('fills compatible slots, rejects duplicates, and replaces only on request', () => {
  const build: Build = slots.map(() => null)
  const [a, b, c] = filterTraits('', 'Offensive')
  expect(destination(build, a, 1)).toBe(1)
  build[1] = a
  expect(destination(build, a, null)).toBe(-1)
  expect(destination(build, b, null)).toBe(0)
  build[0] = b
  expect(destination(build, c, null)).toBe(-1)
  expect(destination(build, c, 2)).toBe(-1)
  expect(destination(build, c, 1)).toBe(1)
})

it('fits two offensive, two defensive, one utility and one ascension', () => {
  const build: Build = slots.map(() => null)
  for (const t of traits) {
    const index = destination(build, t, null)
    if (index >= 0) build[index] = t
  }
  expect(build.map(t => t?.category)).toEqual(['Offensive', 'Offensive', 'Defensive', 'Defensive', 'Utility', 'Ascension'])
})
