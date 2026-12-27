export const categories = ['Offensive', 'Defensive', 'Utility', 'Ascension'] as const
export type Category = typeof categories[number]
export const slots: Category[] = ['Offensive', 'Offensive', 'Defensive', 'Defensive', 'Utility', 'Ascension']
export type Segment = { text: string; style?: string; color?: string; strong?: boolean; icon?: string; ref?: string }
export type Description = { name: string; icon?: string; parts: Segment[]; partial: boolean }
export type Trait = Description & {
  id: string
  category: Category
  cost: number
  origin: string
  search: string
  filters: string[]
  related: string[]
}
export type Option = { id: string; group: string; name: string; count: number }
export type Library = {
  traits: Trait[]
  options: Option[]
  effects: Record<string, Description>
  classIcons: Record<string, string>
}
export function normalize(text: string) {
  return text.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9%]+/g, ' ').trim()
}
