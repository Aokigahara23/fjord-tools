import library from 'virtual:planner-library'
import { normalize, slots, type Category, type Trait } from './types'

export * from './types'
export type Build = (Trait | null)[]
export const { traits, effects, classIcons, options } = library
export const classes = Object.keys(classIcons)
const assets = import.meta.glob<string>('../../../shared/game/assets/{class-icons,effects,stats}/*.png', {
  eager: true, import: 'default', query: '?url',
})
export const asset = (path: string) => assets['../../../shared/game/' + path]

export function matchesFilters(trait: Trait, selected: string[], matchAll: boolean) {
  const has = (id: string) => trait.filters.includes(id)
  return !selected.length || (matchAll ? selected.every(has) : selected.some(has))
}

export function filterTraits(query: string, category: Category | '', selected: string[] = [], matchAll = false, origin = '') {
  const words = normalize(query).split(' ')
  return traits.filter(t => (!category || category === t.category) && (!origin || origin === t.origin)
    && words.every(word => t.search.includes(word))
    && matchesFilters(t, selected, matchAll))
}

export function destination(build: Build, trait: Trait, target: number | null) {
  if (build.some(t => t?.id === trait.id)) return -1
  if (target !== null) return slots[target] === trait.category ? target : -1
  return slots.findIndex((category, i) => category === trait.category && !build[i])
}
