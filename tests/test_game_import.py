"""Integration checks against the generated PC 185812 snapshot."""
import json
from pathlib import Path
import unittest

from PIL import Image

ROOT = Path(__file__).resolve().parents[1] / 'src/shared/game'


class GameImport(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data = json.loads((ROOT / 'game-data.json').read_text(encoding='utf8'))
        cls.nodes = cls.data['entities']

    def actions(self, guid):
        return [a for b in self.nodes[guid]['branches'] for a in b['actions']]

    def test_roster_and_icons(self):
        slots, icons = [], set(self.data['statIcons'].values())
        for faction in self.data['factions']:
            self.assertEqual(len(faction['classes']), 4)
            for role in faction['classes']:
                self.assertEqual(len(role['slots']), 16)
                slots.extend(role['slots'])
                display = role['display']
                self.assertTrue(display['portrait'].startswith('assets/classes/'))
                self.assertTrue(display['icon'].startswith('assets/class-icons/'))
                icons.update([display['icon'], display['portrait']])
                with Image.open(ROOT / display['icon']) as symbol:
                    self.assertIn('A', symbol.getbands())
                    self.assertEqual(symbol.getchannel('A').getextrema(), (0, 255))
        self.assertEqual(len(set(slots)), 384)
        for guid in slots:
            trait = self.nodes[guid]
            self.assertEqual(trait['kind'], 'trait')
            self.assertEqual(self.nodes[trait['modifier']]['display'], trait['display'])
        for node in self.nodes.values():
            if icon := node.get('display', {}).get('icon'):
                icons.add(icon)
        self.assertEqual(len(icons), 188)
        self.assertEqual({ROOT / p for p in icons}, set(ROOT.rglob('*.png')))
        for path in icons:
            with Image.open(ROOT / path) as image:
                image.verify()

    def test_steady_cadence(self):
        root = self.nodes['2949113937965491035']['modifier']
        aegis, strike = '4610526111871503209', '2545383621313331146'
        guard = self.nodes[root]['branches'][0]['conditions'][0]
        self.assertEqual((guard['ref'], guard['scope'], guard['invert']), (strike, 'source', True))
        grant, = self.actions(root)
        self.assertEqual((grant['op'], grant['ref'], grant['values']['StackAmount']['raw']), ('grant', aegis, '1'))
        self.assertEqual(self.nodes[aegis]['source']['values']['MaxStacks']['raw'], '4')
        self.assertEqual([a['ref'] for a in self.actions(aegis) if a['op'] == 'stage'], [strike])
        hits = self.actions(strike)
        self.assertTrue(any(a['raw']['CriticalHit'] for a in hits if a['op'] == 'damage'))
        self.assertEqual([a['values']['coefficient']['raw'] for a in hits if a['raw'].get('TypeFlags') == 2], ['16384'])

    def test_second_wind(self):
        grant, = self.actions('56075284226263102')
        check, *guards = grant['conditions']
        self.assertEqual((check['operator'], check['values']['Threshold']['raw']), ('LessThan', '32768'))
        self.assertTrue(all(g['invert'] for g in guards))
        regen = self.nodes[grant['ref']]
        removed, = [b for b in regen['branches'] if b.get('event', {}).get('type') == 'Removed']
        cooldown = removed['actions'][0]['ref']
        self.assertEqual({g['ref'] for g in guards}, {grant['ref'], cooldown})
        for node, seconds in [(regen, 3), (self.nodes[cooldown], 60)]:
            self.assertEqual(int(node['source']['values']['Duration']['raw']), seconds * 65536)

    def test_tailwind(self):
        actions = self.actions('15282443367150336')
        self.assertEqual([(a['op'], a['raw']['StackAmount']) for a in actions
                          if a['ref'] == '2814316726138321636'], [('grant', 3), ('remove', 3)])
        self.assertEqual([(a['raw']['stat'], a['values']['coefficient']['raw'])
                          for a in self.actions(actions[1]['ref']) if a['type'] == 'StatModifier'],
                         [('StaminaCost', '-1310'), ('DodgeStaminaCost', '1310')])

    def test_spectral_rhythm(self):
        calls = self.actions('3969439348702083196')
        self.assertEqual([(a['ref'], a['raw']['StatusStackMultiplier']) for a in calls],
                         [('1413096500926421354', 2), ('1413096500926421354', 1)])


if __name__ == '__main__':
    unittest.main()
