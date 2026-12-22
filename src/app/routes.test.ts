import { expect, it } from 'vitest'
import { defaultPath, resolveRoute, routes } from './routes'

it.each(['', '#/', '#/class-planner', '#/class-planner/', '#/class-planner?build=123'])(
  'opens the planner for %s',
  hash => expect(resolveRoute(hash)?.path).toBe('/class-planner'),
)

it('keeps unknown paths separate from the default page', () => {
  expect(resolveRoute('#/missing')).toBeUndefined()
})

it('registers unique paths and a default page', () => {
  const paths = routes.map(route => route.path)
  expect(new Set(paths).size).toBe(paths.length)
  expect(paths).toContain(defaultPath)
})
