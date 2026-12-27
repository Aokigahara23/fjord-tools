import type { Component } from 'svelte'
import { buildPrefix, plannerPath } from '../features/class-planner/buildLink'
import ClassPlannerPage from '../features/class-planner/ClassPlannerPage.svelte'

type Route = {
  path: `/${string}`
  title: string
  page: Component
}

export const routes: Route[] = [
  { path: plannerPath, title: 'Class Planner', page: ClassPlannerPage },
]

export const defaultPath = '/class-planner'

export function resolveRoute(hash: string) {
  const path = hash.replace(/^#/, '').split('?')[0].replace(/\/+$/, '')
  if (path.startsWith(buildPrefix)) return routes.find(route => route.path === plannerPath)
  return routes.find(route => route.path === (path || defaultPath))
}
