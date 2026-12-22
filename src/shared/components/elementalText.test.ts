import { expect, it } from 'vitest'
import { elementalText } from './elementalText'
import { catalog } from '../data/catalog'

it('matches status variants and damage phrases', () => {
  const parts = elementalText('Burning, Frozen, Shock buildup, Infected, 30% Bleed damage')
  expect(parts.filter(p => p.element).map(p => p.element)).toEqual(['fire', 'ice', 'lightning', 'plague', 'bleed'])
  expect(parts[parts.length - 1]?.text).toBe('30% Bleed damage')
})

it('leaves other game terms alone', () => {
  const text = 'shockwave, Black Ice, Ice Shards, Radiant Fire, Plague Rat, Frostplate'
  expect(elementalText(text)).toEqual([{ text }])
})

it('preserves the original description of every trait', () => {
  for (const { summary } of catalog) {
    expect(elementalText(summary).map(p => p.text).join('')).toBe(summary)
  }
})
