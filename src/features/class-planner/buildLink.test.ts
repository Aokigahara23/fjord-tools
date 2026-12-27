import { expect, it } from 'vitest'
import { buildHash, readBuild } from './buildLink'
import { slots, traits, type Build } from './library'
import { resolveRoute } from '../../app/routes'

const empty = (): Build => slots.map(() => null)

it('keeps the plain planner URL for an empty build', () => {
  expect(buildHash(empty())).toBe('#/class-planner')
  for (const hash of ['', '#/', '#/class-planner/', '#/class-planner?search=fire']) {
    expect(readBuild(hash)).toEqual(empty())
  }
})

it('preserves every trait in every compatible slot, including gaps', () => {
  for (const trait of traits) {
    slots.forEach((category, i) => {
      if (category !== trait.category) return
      const build = empty()
      build[i] = trait
      const hash = buildHash(build)
      expect(resolveRoute(hash)?.path).toBe('/class-planner')
      expect(readBuild(hash)).toEqual(build)
    })
  }
})

it('round trips the ordered six slots and uses stable GUIDs', () => {
  const build = slots.map((category, i) => traits.filter(t => t.category === category)[i])
  expect(readBuild(buildHash(build))).toEqual(build)
  const [steady] = readBuild('#/class-planner/v1.mem5n3tb80gr')!
  expect(steady?.name).toBe('Steady Cadence')
  expect(buildHash([{ ...steady!, name: 'Renamed' }, ...empty().slice(1)])).toBe('#/class-planner/v1.mem5n3tb80gr')
})

it('rejects unknown, duplicate, misplaced and extra traits without partial imports', () => {
  const code = 'mem5n3tb80gr'
  for (const bad of ['', 'unknown', code + '.unknown', code + '.' + code, '0.0.' + code, '0.0.0.0.0.0.0']) {
    expect(readBuild('#/class-planner/v1.' + bad)).toBeNull()
  }
})
