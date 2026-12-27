import { expect, test } from 'vitest'
import { paths, type Branch, type Entity, type Guid } from './schema'

// Selected fields from the PC 185812 snapshot.
function modifier(...branches: Branch[]): Entity {
  return { kind: 'modifier', branches }
}

test('Steady Cadence keeps the guard and keyword separate from actions', () => {
  const root = '3351359151147831667'
  const aegis = '4610526111871503209'
  const strike = '2545383621313331146'
  const entry = modifier({
    path: 'Modifiers[0]', event: { path: 'Event', type: 'ModifierDamageEvent', source: 'Owner' },
    conditions: [{ path: 'Event.MetaConditions.SourceConditions[0]', type: 'Status',
      scope: 'source', invert: true, ref: strike }],
    actions: [{ path: 'Payload.Payloads[0]', op: 'grant', type: 'StatusPayload', ref: aegis,
      values: { StackAmount: { raw: '1', encoding: 'integer', unit: 'stacks' } } }],
  })
  entry.display = { name: 'Steady Cadence', template: '', keywords: [{ mode: 'override', refs: [aegis] }] }
  const graph = {
    [root]: entry,
    [aegis]: modifier({ path: 'Stages[0]', actions: [
      { path: 'ModifierDataRef', type: 'AtMaxStacks', op: 'stage', ref: strike },
    ] }),
    [strike]: modifier({ path: 'Modifiers', actions: [
      { path: '[0]', op: 'damage', type: 'CustomDamageModifier', raw: { CriticalHit: true } },
      { path: '[1]', op: 'damage', type: 'CustomDamageModifier', raw: { TypeFlags: 2 },
        values: { PoiseDamagePercentage: { raw: '16384', encoding: 'fixed16', unit: 'ratio' } } },
    ] }),
    '2677185794236059670': modifier(),
  }
  graph[aegis].source = { path: '', type: 'Modifier', raw: { MaxStacks: 4 } }
  const actions = [...paths(graph, root)].map(p => p[p.length - 1].action)
  expect(actions.map(a => a.op)).toEqual(['grant', 'stage', 'damage', 'damage'])
  expect(Number(actions[3].values?.PoiseDamagePercentage.raw) / 65536).toBe(0.25)
})

test('Second Wind starts cooldown on removal and excludes equality', () => {
  const root = '56075284226263102'
  const regen = '4247758558347039742'
  const cooldown = '4180707866275770214'
  const entry = modifier({ path: 'Modifiers[0]', event: { path: 'Event', type: 'ModifierHealEvent', raw: { EventTypes: 2 } },
    conditions: [
      { path: 'health', type: 'Health', scope: 'owner', invert: false, operator: 'LessThan',
        values: { threshold: { raw: '32768', encoding: 'fixed16', unit: 'ratio' } } },
      ...[regen, cooldown].map((ref, i) => ({ path: 'status/' + i, type: 'Status',
        scope: 'owner' as const, invert: true, ref: ref as Guid })),
    ], actions: [{ path: 'regen', type: 'StatusPayload', op: 'grant', ref: regen }] })
  const graph = { [root]: entry, [regen]: modifier({
    path: 'removed', event: { path: 'Event', type: 'Removed' },
    actions: [{ path: 'cooldown', type: 'StatusPayload', op: 'grant', ref: cooldown }],
  }) }
  const eligible = (health: number, active: Guid[]) => entry.branches[0].conditions?.every(c =>
    c.ref ? c.invert !== active.includes(c.ref as Guid)
      : c.operator === 'LessThan' && health < Number(c.values?.threshold.raw))
  expect([eligible(32768, []), eligible(32767, []), eligible(1, [regen]), eligible(1, [cooldown])])
    .toEqual([false, true, false, false])
  expect([...paths(graph, root)][1][1].branch.event?.type).toBe("Removed")
  expect([...paths(graph, root)].map(p => p.map(a => a.action.ref))).toEqual([[regen], [regen, cooldown]])
})

test('Tailwind preserves independent branches and opposite operations', () => {
  const root = '15282443367150336'
  const ref = '2814316726138321636'
  const values = { StackAmount: { raw: '3', unit: 'stacks', encoding: 'integer' } } as const
  const graph = { [root]: modifier(
    { path: 'Modifiers[0]', actions: [{ path: 'grant', type: 'StatusPayload', op: 'grant', ref, values }] },
    { path: 'Modifiers[1]', actions: [{ path: 'cost', type: 'Modifier', op: 'call', ref: '3757374964432160202' }] },
    { path: 'Modifiers[2]', actions: [{ path: 'remove', type: 'RemoveStatusPayload', op: 'remove', ref, values }] },
  ) }
  expect([...paths(graph, root)].filter(([a]) => a.action.ref === ref).map(([a]) => a.action.op)).toEqual(['grant', 'remove'])
})

test('Spectral Rhythm preserves both callers and stops a synthetic cycle', () => {
  const root = '3969439348702083196'
  const ref = '1413096500926421354'
  const graph = { [root]: modifier(...[2, 1].map((StatusStackMultiplier, i): Branch => ({
    path: 'Modifiers[' + i + ']', actions: [{ path: 'Payload.Payloads[0]', type: 'ConditionalGroupPayload',
      op: 'call', ref, raw: { StatusStackMultiplier } }],
  }))), [ref]: modifier({ path: 'synthetic', actions: [{ path: 'loop', type: 'test', op: 'call', ref }] }) }
  expect([...paths(graph, root)].filter(p => p.length === 2).map(([a]) => a.action.raw?.StatusStackMultiplier))
    .toEqual([2, 1])
})
