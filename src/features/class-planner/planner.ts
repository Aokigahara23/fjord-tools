import { catalog as data } from '../../shared/data/catalog'

export const categories = ['Offensive', 'Defensive', 'Utility', 'Ascension'] as const
export type Category = typeof categories[number]
export const slots: Category[] = ['Offensive', 'Offensive', 'Defensive', 'Defensive', 'Utility', 'Ascension']

export const traits = data.map(item => {
  const category = categories.find(c => c === (item.category === 'Augment' ? 'Ascension' : item.category))
  if (!category) throw new Error('Unknown trait category: ' + item.category)
  return { ...item, category, search: (item.name + ' ' + item.summary).toLowerCase() + ' ' + item.terms }
})
export type Trait = typeof traits[number]
export type Build = (Trait | null)[]

export function filterTraits(query: string, category: Category | '', origin: string) {
  const words = query.toLowerCase().replace(/’/g, "'").match(/[\w%'-]+/g) ?? []
  return traits.filter(t => (!category || category === t.category)
    && (!origin || origin === t.origin) && words.every(word => t.search.includes(word)))
}

export function destination(build: Build, trait: Trait, target: number | null) {
  if (build.some(t => t?.name === trait.name)) return -1
  if (target !== null) return slots[target] === trait.category ? target : -1
  return slots.findIndex((category, i) => category === trait.category && !build[i])
}
