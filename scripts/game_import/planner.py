"""Structural projections for the planner. Never evaluate or sum alternative paths."""
from struct import unpack_from

from .database import require

# StatType values in PC 185812 global-metadata.dat, documented in stage 1.
STATS = {
    0: 'MaxHealth',
    4: 'FocusCost',
    5: 'Lifesteal',
    8: 'ParryWindow',
    10: 'BackstabDamage',
    11: 'Damage',
    12: 'PoiseDamage',
    15: 'RunStaminaCost',
    21: 'CriticalDamage',
    23: 'CriticalDamageChance',
    31: 'StaminaCost',
    33: 'DamageTaken',
    35: 'IceDamage',
    37: 'DodgeStaminaCost',
    39: 'BuildupRecoveryRate',
    41: 'StaminaRegen',
    43: 'Healing',
    44: 'StaggerTaken',
    45: 'MovementSpeed',
    47: 'FocusGain',
    54: 'SlowDown',
    55: 'PoiseDefense',
    58: 'LightningDamage',
    61: 'PhysicalDamage',
    63: 'AllElementalDamage',
    64: 'ShockBuildupDealt',
    67: 'FrostBuildupResistance',
    72: 'AttackSpeed',
    76: 'ElementalDamageTaken',
    77: 'FireDamageOverTime',
    78: 'IceDamageOverTime',
    79: 'LightingDamageOverTime',
    80: 'PlagueDamageOverTime',
    88: 'HealthRally',
    94: 'PhysicalDamageTaken',
    96: 'BasicDamage',
    98: 'ChargedDamage',
    99: 'RuneDamage',
    100: 'BuildupDealt',
    108: 'Armor',
    109: 'BarrierGain',
    111: 'AttackStaminaCost',
    113: 'BleedDamage',
    116: 'BleedDamageOverTime',
    117: 'FatalityThreshold',
    123: 'DodgeWindow',
    127: 'ExtendedRange',
    128: 'ChargeSpeed',
    137: 'HealthRallyRecovery',
    142: 'ProjectileSplitCount',
    144: 'SuspicionDecayRate',
    145: 'ChanceToNotConsumeConsumable',
    152: 'PerfectChargeWindow',
}
CATEGORIES = {1: 'Offensive', 2: 'Defensive', 3: 'Utility', 4: 'Augment'}
TRIGGERS = {1: 'Owner', 2: 'Enemy', 3: 'Both', 4: 'NearbyAllies'}
TARGETS = {1: 'Owner', 2: 'Enemy', 3: 'All', 4: 'Custom'}
LIFETIME = {1: 'Added', 2: 'Removed', 4: 'StackCountIncreased', 8: 'StackCountDecreased', 16: 'Disabled'}


def quantity(raw, unit):
    return {'raw': str(raw), 'unit': unit, 'encoding': 'integer' if unit == 'stacks' else 'fixed16'}


def describe(kind, obj, path):
    result = {'type': kind, 'path': path}
    # Keep branch-specific scalar parameters without copying entire payload trees.
    raw = {k: v for k, v in obj.items() if isinstance(v, (int, str))}
    if kind == 'StatModifier':
        raw['stat'] = STATS[obj['StatType']]
        raw['mode'] = ('Base', 'Percentage', 'CompoundingPercentage')[obj['ModificationType']]
    if raw:
        result['raw'] = raw
    values = {}
    if 'StackAmount' in raw:
        values['StackAmount'] = quantity(raw['StackAmount'], 'stacks')
    for key in ('Period', 'Duration', 'Threshold'):
        item = obj.get(key)
        if isinstance(item, dict) and 'RawValue' in item:
            unit = 'unknown'
            if key == 'Threshold' and obj.get('AmountType') == 2:
                unit = 'ratio'
            elif key == 'Duration' and kind == 'ModifierTimeDuration':
                unit = 'seconds'
            elif key == 'Period' and obj.get('PeriodType') == 0:
                unit = 'seconds'
            values[key] = quantity(item['RawValue'], unit)
    keys = obj.get('ScalingData', {}).get('Scaling', {}).get('Keys')
    if keys and keys.get('ext') == 42:
        data = bytes.fromhex(keys['hex'])
        if len(data) == 18 and data[:2] == b'\x00\x0c':
            x, y = unpack_from('<qq', data, 2)
            ratio = kind == 'CustomDamageModifier' or (kind == 'StatModifier' and raw.get('ModificationType') in (1, 2))
            values['key'] = quantity(x, 'unknown')
            values['coefficient'] = quantity(y, 'ratio' if ratio else 'unknown')
    if values:
        result['values'] = values
    return result


def conditions(value, path, scope):
    if isinstance(value, dict):
        for key, child in value.items():
            if 'Condition' in key:
                role = 'source' if key.startswith('Source') else 'target' if key.startswith('Target') else scope
                yield from conditions(child, f'{path}.{key}', role)
    elif isinstance(value, list):
        if len(value) == 2 and isinstance(value[0], dict) and 'uuid' in value[0]:
            tag, obj = value
            item = describe(tag['type'], obj, path)
            item.update(scope=scope, invert=bool(obj.get('Invert')))
            if 'ComparisonType' in obj:
                item['operator'] = ['LessThan', 'GreaterThanOrEqual', 'Modulo', 'Equal'][obj['ComparisonType']]
            if 'StatusRefToCheck' in obj:
                item['ref'] = str(obj['StatusRefToCheck']['Id']['Value'])
            children = list(conditions(obj, path + '[1]', scope))
            if children:
                item['children'] = children
            yield item
        else:
            for i, child in enumerate(value):
                yield from conditions(child, f'{path}[{i}]', scope)


def action(kind, obj, path):
    item = describe(kind, obj, path)
    op, field = {
        'StatusPayload': ('grant', 'ModifierRef'),
        'RemoveStatusPayload': ('remove', 'ModifierRef'),
        'ConditionalGroupPayload': ('call', 'ConditionalPayloadDataRef'),
        'StackStage': ('stage', 'ModifierDataRef'),
        'CascadePayload': ('call', 'Cascade'),
        'CascadeModifier': ('call', 'Cascade'),
    }.get(kind, ('damage' if 'Damage' in kind else 'modify' if kind.endswith('Modifier') else 'other', None))
    item['op'] = op
    if field and (target := obj[field]['Id']['Value']):
        item['ref'] = str(target)
    for key in ('StatusTarget', 'RemovalTarget', 'PayloadTarget'):
        if key in obj:
            item['recipient'] = str(obj[key])
    if obj.get('StackAmountProvider'):
        item['provider'] = obj['StackAmountProvider'][0]['type']
    if obj.get('ConditionalPayloads'):
        item['branches'] = list(branches(obj, path + '[1].'))
    return item


def payloads(obj, path):
    for i, (tag, body) in enumerate(obj['Payloads']):
        location = f'{path}.Payloads[{i}]'
        item = action(tag['type'], body, location)
        item['conditions'] = list(conditions(body, location + '[1]', 'recipient'))
        yield item


def branches(raw, prefix=''):
    for i, (tag, body) in enumerate(raw.get('CustomScalerData', {}).get('Collection', [])):
        if tag['type'] == 'StackScaler':
            path = f'CustomScalerData.Collection[{i}]'
            target = body['StatusRefToCheck']['Id']['Value']
            if target:
                yield {'path': path, 'actions': [{'type': 'StackScaler', 'op': 'scaleBy',
                                                  'ref': str(target), 'path': path}]}
    for i, obj in enumerate(raw.get('ConditionalPayloads', [])):
        path = f'{prefix}ConditionalPayloads[{i}]'
        yield {'path': path, 'conditions': list(conditions(obj, path, 'source')),
               'actions': list(payloads(obj, path))}
    for i, (tag, body) in enumerate(raw.get('Modifiers', [])):
        kind = tag['type']
        path = f'Modifiers[{i}][1]'
        if kind == 'LifetimeEventModifier':
            for j, event in enumerate(body['Events']):
                p = f'{path}.Events[{j}]'
                trigger = event['TriggerOn']
                yield {'path': p, 'event': describe(LIFETIME.get(trigger, kind), event, p),
                       'conditions': list(conditions(event, p, 'owner')),
                       'actions': list(payloads(event['Payload'], p + '.Payload'))}
            continue
        branch = {'path': path, 'conditions': list(conditions(body, path, 'owner'))}
        if kind == 'EventEffectModifier':
            tag, event = body['Event']
            info = describe(tag['type'], event, path + '.Event')
            for key, role, labels in [('Triggers', 'source', TRIGGERS), ('Targets', 'target', TARGETS)]:
                if key in event:
                    info[role] = labels.get(event[key], str(event[key]))
            branch['event'] = info
            branch['conditions'].extend(conditions(event, path + '.Event[1]', 'event'))
        if kind == 'PeriodicModifier':
            branch['event'] = describe(kind, body, path)
        if 'Payload' in body:
            branch['actions'] = list(payloads(body['Payload'], path + '.Payload'))
        elif kind == 'StackStageModifier':
            branch['actions'] = [action('StackStage', stage, f'{path}.Stages[{j}]')
                                 for j, stage in enumerate(body['Stages'])]
        else:
            branch['actions'] = [action(kind, body, path)]
        yield branch


def keywords(raw):
    for _, meta in raw.get('Meta', {}).get('MetaCollection', []):
        for key, mode in [('OverrideKeywords', 'override'), ('AppendKeywords', 'append')]:
            if meta.get(key) or (mode == 'override' and meta.get('OverrideExtractedKeywords')):
                yield {'mode': mode, 'refs': [str(x['Id']['Value']) for x in meta[key] if x['Id']['Value']]}


def project(roster, records, localized):
    classes, factions, displays = localized
    entities = {}
    for guid, source in records.items():
        raw = source['raw']
        kind = {'CharacterClassTraitData': 'trait', 'ModifierData': 'modifier',
                'ConditionalGroupPayloadData': 'table'}.get(source['type'], 'other')
        node = {'kind': kind, 'source': {'path': '', **source}, 'branches': list(branches(raw))}
        if source['type'] == 'ModifierData':
            values = {'MaxStacks': quantity(raw['MaxStacks'], 'stacks')}
            if raw.get('Duration'):
                tag, duration = raw['Duration']
                values.update(describe(tag['type'], duration, 'Duration').get('values', {}))
            node['source']['values'] = values
        if raw.get('EntityCondition'):
            node['conditions'] = list(conditions(raw['EntityCondition'], 'EntityCondition', 'owner'))
        if guid in displays:
            display = displays[guid]
            display['keywords'] = list(keywords(raw))
            if any(display.values()):
                node['display'] = display
        entities[str(guid)] = node

    groups = {key: {'id': f'concept:faction:{key}', 'display': display, 'classes': []}
              for key, display in sorted(factions.items())}
    for guid, obj in sorted(roster.items(), key=lambda pair: pair[1]['Class']):
        slots = []
        for slot in obj['Traits']:
            trait = str(slot['Trait']['Id']['Value'])
            slots.append(trait)
            node = entities[trait]
            raw = node['source']['raw']
            modifier = str(raw['Modifier']['Id']['Value'])
            display = entities[modifier]['display']
            require(display['name'] and display['template'], f'Missing localization for {trait}')
            node.update(category=CATEGORIES[raw['Category']], modifier=modifier, cost=slot['Cost'],
                        tier=None, display=display)
        groups[obj['Faction']]['classes'].append({'id': str(guid), 'display': classes[obj['Class']], 'slots': slots})
    require(len(groups) == 6 and all(len(g['classes']) == 4 for g in groups.values()), 'Invalid factions')
    return list(groups.values()), entities
