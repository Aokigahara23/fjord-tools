import { expect, it } from 'vitest'
import { destination, filterTraits, slots, traits, type Build } from './planner'

it('indexes distinct traits from all classes', () => {
  expect(new Set(traits.map(t => t.name)).size).toBe(384)
  expect(new Set(traits.map(t => t.origin)).size).toBe(24)
})

it('matches names and effect terms regardless of case', () => {
  expect(filterTraits('  FLEETfoot ', '', '')[0].name).toBe('Fleetfoot')
  expect(filterTraits('ranged quick', 'Defensive', 'Archer').map(t => t.name)).toContain('Fleetfoot')
  expect(filterTraits('Fleetfoot', 'Utility', '')).toEqual([])
})

it('fills compatible slots, rejects duplicates, and replaces only on request', () => {
  const build: Build = slots.map(() => null)
  const [a, b, c] = filterTraits('', 'Offensive', '')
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
