import { expect, it } from 'vitest'
import { catalog, loadCatalog } from './catalog'
import source from './game.yaml?raw'

it('resolves shared effects and nested skills', () => {
  const hunt = catalog.find(t => t.name === 'Relentless Hunt')!
  expect(hunt.summary).toContain('Fervor')
  const updated = loadCatalog(source.replace(hunt.related[0].description, 'Updated bonus'))
  const linked = catalog.filter(t => t.related.includes(hunt.related[0]))
  expect(linked.length).toBeGreaterThan(1)
  expect(updated.filter(t => t.terms.includes('updated bonus')).map(t => t.name)).toEqual(linked.map(t => t.name))
  expect(catalog.find(t => t.name === 'Kinship')?.related.map(e => e.name)).toEqual(['Kinship', 'Fletchy'])
})

it('rejects broken references', () => {
  expect(() => loadCatalog(source.replace('{fervor}', '{missing}'))).toThrow('missing')
})

it('provides every trait with readable text and no unresolved game markup', () => {
  for (const trait of catalog) {
    expect(trait.summary.trim(), trait.name).not.toBe('')
    expect(trait.summary, trait.name).not.toMatch(/[{}]|<\/?style|\[(Stat|Icon)/)
  }
})

it('links named effects and resolves plural references without duplicate definitions', () => {
  const rite = catalog.find(t => t.name === 'Rite of Embers')!
  expect(rite.related.map(e => e.name)).toContain("Zealot's Flame")
  const lances = catalog.find(t => t.summary.includes('Stormlances') && t.summary.includes('Max Stormlances'))!
  expect(lances.related.filter(e => e.name === 'Stormlance')).toHaveLength(1)
})

it('marks full effect names including plurals for emphasis', () => {
  const effects = (name: string) => catalog.find(t => t.name === name)!
    .summaryParts.filter(part => part.effect).map(part => part.text)
  expect(effects('Rite of Embers')).toEqual(["Zealot's Flame"])
  expect(effects('Relentless Hunt')).toEqual(['Fervor'])
  expect(effects('Stormcaller')).toContain('Tempest Spheres')
})
