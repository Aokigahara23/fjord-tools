import type { Entity } from '../../../shared/data/schema'

export const schoolGroup = 'Damage schools'

// PC 185812 DamageSchool enum. Display names follow the English trait styles.
export const schools = [
  { code: 4, name: 'Fire', terms: 'heat burn burning burned' },
  { code: 5, name: 'Ice', terms: 'cold frost freeze freezing frozen' },
  { code: 6, name: 'Lightning', terms: 'electric shock shocking shocked' },
  { code: 1, name: 'Bleed', terms: 'bleeding' },
  { code: 7, name: 'Plague', terms: 'infection infecting infected' },
  { code: 9, name: 'Physical', terms: '' },
]

export function schoolIcon(name: string) {
  return 'assets/stats/uiStat' + name + (name === 'Bleed' ? '' : 'Damage') + '.png'
}

// Read only damage on invoked cascades. Following every reference would also
// include the effects of statuses that are merely checked or removed.
export function damageCodes(node: Entity | undefined) {
  if (node?.source?.type.endsWith('ProjectileData')) {
    const strikes = node.source.raw?.StrikeDamageData as { DamageSchool: number } | { DamageSchool: number }[] | undefined
    return [strikes].flat().map(hit => hit?.DamageSchool)
  }
  if (node?.source?.type !== 'CascadeStaticData') return []
  const events = node.source.raw?.Events as { Settings?: { Damage?: { Damage?: { DamageSchool?: number } } } }[] | undefined
  return events?.map(e => e.Settings?.Damage?.Damage?.DamageSchool) ?? []
}
