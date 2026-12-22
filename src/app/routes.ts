import type { Component } from 'svelte'
import ClassPlannerPage from '../features/class-planner/ClassPlannerPage.svelte'

type Route = {
  path: `/${string}`
  title: string
  page: Component
}

export const routes: Route[] = [
  { path: '/class-planner', title: 'Class Planner', page: ClassPlannerPage },
]

export const defaultPath = '/class-planner'

export function resolveRoute(hash: string) {
  const path = hash.replace(/^#/, '').split('?')[0].replace(/\/+$/, '')
  return routes.find(route => route.path === (path || defaultPath))
}
