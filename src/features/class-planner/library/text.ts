import type { Branch, Entity } from '../../../shared/data/schema'
import type { Segment } from './types'

// Other named styles in the PC 185812 Unity style sheet, alongside Trait*.
const styles: Record<string, string> = {
  Heavy: '#B79052', Positive: '#5B9968', Negative: '#F15E4B', Highlight: '#F2E6BD',
  Fire: '#F09000', Plague: '#9060F0',
}

export function parse(text: string, colors: Record<string, string>, icons: Record<string, string>,
  links: Map<string, string>) {
  const parts: Segment[] = []
  const stack: string[] = []
  for (const token of text.split(/(<style=\w+>|<\/style>|\[\w+\])/g)) {
    if (!token) continue
    if (token.startsWith('<style=')) stack.push(token.slice(7, -1))
    else if (token === '</style>') stack.pop()
    else if (token.startsWith('[')) {
      const icon = icons['ui' + token.slice(1, -1)]
      if (icon) parts.push({ text: '', icon })
    } else {
      const style = stack.at(-1) ?? ''
      const color = colors[style] ?? styles[style]
      const ref = links.get(token.trim().toLowerCase())
      parts.push({ text: token.replace(/ +/g, ' '), color, style: style || undefined, strong: style === 'Heavy' || undefined, ref })
    }
  }
  return parts
}

// Only constant curves have a single safe display value. Preserve varying curves in game-data.
function coefficients(value: unknown): number[] {
  if (!value || typeof value !== 'object') return []
  if ('ext' in value && value.ext === 42 && 'hex' in value && typeof value.hex === 'string') {
    const bytes = new DataView(Uint8Array.from(value.hex.match(/../g) ?? [], h => parseInt(h, 16)).buffer)
    if (bytes.getUint16(0) !== 12 || bytes.byteLength % 16 !== 2) return []
    const ys = new Set<number>()
    for (let i = 10; i < bytes.byteLength; i += 16) ys.add(Number(bytes.getBigInt64(i, true)) / 65536)
    return ys.size === 1 ? [...ys] : []
  }
  return Object.values(value).flatMap(coefficients)
}

function* amounts(branches: Branch[], names: Map<string, string>): Generator<[string, number, boolean]> {
  for (const branch of branches) {
    for (const a of branch.actions) {
      if (a.branches) yield* amounts(a.branches, names)
      const n = Number(a.raw?.StackAmount)
      if (a.op === 'grant' && a.ref && n > 0) {
        yield [names.get(a.ref) ?? '', n, !!branch.conditions?.some(c => c.type === 'EntityAlwaysCondition')]
      }
    }
  }
}

export function resolve(node: Entity, linked: Entity[], labels: Map<string, string>) {
  const template = node.display?.template ?? ''
  if (!template.includes('{')) return { text: template, partial: false }
  const name = node.display?.name ?? ''
  const args: Record<number, string | undefined> = {}
  const actions = node.branches.flatMap(b => b.actions)
  const grants = actions.filter(a => a.op === 'grant' && Number(a.raw?.StackAmount) > 0)
  const stacks = grants.map(a => String(a.raw?.StackAmount))
  const names = linked.map(v => v.display?.name)
  const effect = (label: string) => names.find(x => x === label)
  const grantsByName = [node, ...linked.filter(v => !v.display?.name)]
    .flatMap(v => [...amounts(v.branches, labels)])
  function count(label: string) {
    const matches = grantsByName.filter(([target]) => target === label)
    const fallback = matches.find(([, , unconditional]) => unconditional)
    if (fallback) return String(fallback[1])
    if (matches.length && matches.every(([, n]) => n === matches[0][1])) return String(matches[0][1])
    return undefined
  }
  const values = coefficients(node.source?.raw?.Modifiers)
  const percent = (i = 0) => values[i] === undefined ? undefined : Math.round(Math.abs(values[i]) * 100) + '%'
  const duration = (v: Entity) => Number(v.source?.values?.Duration?.raw) / 65536
  const period = node.branches.find(b => b.event?.values?.Period)?.event?.values?.Period.raw
  const numeric = (n: number) => Number.isFinite(n) ? String(n) : undefined

  // Token positions belong to individual localization templates. No universal {1} rule.
  switch (name) {
    case 'Guardian Wing':
      args[1] = percent()
      args[5] = effect('Bastion')
      args[2] = numeric(duration(linked.find(v => v.source?.asset === 'kinshipFletchyRescue') ?? node))
      break
    case 'Vanish':
      args[1] = numeric(duration(linked.find(v => v.source?.asset === 'assassinVanishCounter') ?? node))
      break
    case 'Final Glance': args[0] = numeric(Number(period) / 65536); break
    case 'Probing Thrust': args[8] = count('Needle Thread'); break
    case 'Slip the Blade': case 'Stop Hit': args[1] = count('Counterstrike'); break
    case 'Hack': case 'Master of Battle': args[1] = count('Bloodlust'); break
    case 'Blood Feud': args[0] = count('Savagery'); break
    case 'Through the Guard': {
      const hit = linked.flatMap(v => v.branches).flatMap(b => b.actions)
        .find(a => a.type === 'CustomDamageModifier' && a.raw?.TypeFlags === 32)
      if (hit?.values?.coefficient) args[1] = Math.round(Number(hit.values.coefficient.raw) / 65536 * 100) + '%'
      break
    }
    case 'Double Edged Axe': {
      const stats = linked.find(v => v.branches.some(b => b.actions.some(a => a.raw?.stat === 'PhysicalDamageTaken')))
      if (stats) {
        const [damage, taken] = coefficients(stats.source?.raw?.Modifiers)
        if (damage && taken) { args[2] = Math.round(damage * 100) + '%'; args[3] = Math.round(taken * 100) + '%' }
      }
      break
    }
    case 'Sentence':
      args[0] = percent(0)
      if (values[4] !== undefined) args[8] = Math.abs(values[4] * 100) + '%'
      args[6] = percent(3)
      break
    case 'Circuit Breaker': case 'Offering':
      args[0] = effect(name === 'Offering' ? 'Sanctuary' : 'Stormstrike')
      args[1] = stacks[0]; args[2] = stacks[1]; break
    case 'Steady Cadence': case 'Aegis Charge': case 'Smite the Fallen': case 'Sworn Shield':
    case 'Gutting Step':
      stacks.forEach((v, i) => args[i + 1] = v)
      break
    case 'Razor Gale':
      args[1] = effect('Razor')
      args[2] = stacks[0]
      break
    case 'Composure': case 'Razor Rain':
      args[0] = stacks[0]; args[2] = effect('Razor'); break
    case 'Coagulate': case 'First Cut': case 'Blood Debt':
      args[2] = stacks[0]; args[3] = stacks[1]; break
    case 'Tailwind': case 'Wind Shear':
      args[1] = effect('Slipstream')
      if (name === 'Tailwind') args[2] = stacks[0]
      else { args[2] = effect('Aegis Strike'); args[3] = stacks[0] }
      break
    case 'Windstep': args[1] = stacks[0]; args[0] = effect('Slipstream'); break
    case 'Aiming Discipline':
      args[2] = effect('Aim'); args[3] = stacks[0]; args[5] = stacks[2]; break
    case 'Slipstream Reversal':
      args[0] = numeric(Number(period) / 65536)
      args[1] = effect("Spear's Reach")
      args[2] = effect('Slipstream')
      args[4] = count('Slipstream')
      break
    case "Spear's Reach": args[0] = effect(name); break
    case 'Failsafe Landing': case 'Thunder Veil':
      args[1] = effect("Spear's Reach"); args[0] = percent(); break
    case 'Stakeout': args[1] = effect('Sixth Sense'); break
    case 'War Chant': args[0] = effect('Fervor'); break
    case 'Stand Fast': args[0] = effect('Bastion'); break
    case 'Open Hand': args[1] = effect('Clarity'); break
    case 'Refrain': case 'Warding Verse': args[0] = count('Litany'); args[1] = effect('Litany'); break
    case 'Trial by Fire': args[1] = count('Radiant Fire'); args[0] = effect('Radiant Fire'); break
    case 'Afterglow': case 'Devotion': args[1] = effect('Radiant Fire'); args[2] = count('Radiant Fire'); break
    case 'Rite of Embers': args[1] = effect("Zealot's Flame"); args[2] = count("Zealot's Flame"); break
    case 'Tithe': args[1] = effect('Sanctuary'); args[2] = count('Sanctuary'); break
    case 'Conductor': args[1] = effect('Tempest Sphere'); args[2] = count('Tempest Sphere'); break
    case 'Heavy Hands': args[1] = count('Primal Smash'); args[0] = effect('Primal Smash'); break
    case 'Shrug It Off': case 'Meet It Head On': args[1] = count('Savagery'); args[0] = effect('Savagery'); break
    case 'Rage': case 'Maniac': args[1] = numeric(duration(node)); break
    case 'Unfelled': case 'Grave Debt': case 'Measured Reply': case 'Unbroken Advance': case 'Apparition':
      if (name === 'Unbroken Advance') args[9] = count('Needle Thread')
      args[name === 'Unfelled' ? 1 : 0] = numeric(duration(linked.find(v => !v.display?.name && duration(v)) ?? node))
      break
    case 'Mend': args[0] = numeric(Number(period) / 65536); args[1] = percent(); break
    case 'Tireless Watch': args[1] = percent(); break
    case 'Shield Doctrine': args[0] = numeric(values[0]); break
    case 'Killing Intent': args[0] = percent(); args[1] = percent(1); break
    case 'Unbroken Watch': case 'Magnificent Sword': case 'Suppress': case 'Unbreakable':
    case 'Answering Cut': case 'Keen Eye': case 'Still Mind': case "Razor's Edge":
    case 'Blood Drinker': case 'Reckless Butcher': case 'Skybreaker': case 'Toll': case 'Brawn':
    case 'Vulnerability': case 'Withdrawal': case 'Fervor': case 'Bastion': case 'Quick':
    case 'Loophole': case 'Tear Them Apart': case 'Clarity':
      args[0] = percent(); break
  }
  const filled = template.replace(/\{(\d+)\}/g, (token, n) => args[n] ?? token)
  // Never publish an unbound token or guess a quantity. Keep independent complete clauses.
  if (!filled.includes('{')) return { text: filled, partial: false }
  const text = filled.replace(/<style=TraitStat>\{\d+\} faster<\/style>/g, 'faster')
    .replace(/ by <style=TraitLoss>\{\d+\}<\/style>/g, '')
    .replace(/(grant[s]?|apply|gain) \{\d+\} (?=<style=Heavy>)/g, '$1 ')
    .replace(/ \{\d+\} faster/g, ' faster')
    .replace(/ (increased|reduced) by \{\d+\}/g, ' $1').split(/(?<=\.) |\n/).filter(line => !line.includes('{')).join('\n')
  return { text, partial: filled.includes('{') }
}
