const patterns = {
  fire: 'Burn(?:s|ing|ed)?|Fire',
  ice: 'Freez(?:e|es|ing)|Frozen|Frost|Ice',
  lightning: 'Shock(?:s|ed|ing)?|Lightning',
  plague: 'Infect(?:ion|ed|ing|s)?|Plague',
  bleed: 'Bleed(?:s|ing)?',
}

export type Element = keyof typeof patterns
const elements = Object.keys(patterns) as Element[]
const terms = elements.map(key => '(' + patterns[key] + ')').join('|')
const matcher = new RegExp(
  '\\b(?:\\d+(?:\\.\\d+)?% (?:base )?)?(?:' + terms + ')(?: damage| buildup| infusion)?\\b',
  'gi',
)

export function elementalText(text: string) {
  const parts: { text: string; element?: Element }[] = []
  let start = 0
  const regex = new RegExp(matcher)
  let match: RegExpExecArray | null
  while ((match = regex.exec(text))) {
    const index = match.index
    // Named abilities and summons are distinct from damage and status effects.
    if (/^(?:fire|ice|plague|frost)$/i.test(match[0]) &&
        (/(?:Radiant|Black) $/.test(text.slice(0, index)) ||
         /^ (?:Shards?|Rats?|Mage)\b/.test(text.slice(index + match[0].length)))) continue
    if (index > start) parts.push({ text: text.slice(start, index) })
    parts.push({ text: match[0], element: elements[match.slice(1).findIndex(Boolean)] })
    start = index + match[0].length
  }
  if (start < text.length) parts.push({ text: text.slice(start) })
  return parts
}
