import catalog from './icon-catalog.json'
import { DUOTONE, FILL } from './app-icons.generated'

/**
 * App icons. Trackers, settings rows and empty states draw these instead of emoji.
 *
 * A tracker can name an icon directly in its emoji field as "icon:<name>". Older
 * trackers still hold a real emoji; those are mapped to the closest icon here, so
 * nothing in anyone's data has to change.
 */

export type IconWeight = 'duotone' | 'fill'

const ICON_PREFIX = 'icon:'

// Hand-drawn in Phosphor's style (256 grid, 16px strokes, 20% duotone layer)
const sneezeStroke =
  '<g fill="none" stroke="currentColor" stroke-width="16" stroke-linecap="round" stroke-linejoin="round">' +
  '<circle cx="112" cy="128" r="88"/>' +
  '<polyline points="68 102 92 116 68 130"/>' +
  '<polyline points="156 102 132 116 156 130"/>' +
  '<ellipse cx="112" cy="170" rx="16" ry="12"/>' +
  '<line x1="214" y1="138" x2="242" y2="126"/>' +
  '<line x1="218" y1="166" x2="246" y2="166"/>' +
  '<line x1="214" y1="194" x2="242" y2="206"/>' +
  '</g>'

const CUSTOM: Record<IconWeight, Record<string, string>> = {
  duotone: {
    sneeze: '<circle cx="112" cy="128" r="88" opacity="0.2"/>' + sneezeStroke,
  },
  fill: {
    sneeze:
      '<circle cx="112" cy="128" r="96"/>' +
      '<g fill="none" stroke-width="16" stroke-linecap="round" stroke-linejoin="round">' +
      '<g stroke="var(--icon-cutout, #fff)"><polyline points="68 102 92 116 68 130"/><polyline points="156 102 132 116 156 130"/>' +
      '<ellipse cx="112" cy="170" rx="16" ry="12"/></g>' +
      '<g stroke="currentColor"><line x1="222" y1="134" x2="246" y2="124"/><line x1="226" y1="166" x2="250" y2="166"/><line x1="222" y1="198" x2="246" y2="208"/></g>' +
      '</g>',
  },
}

const REGISTRY: Record<IconWeight, Record<string, string>> = {
  duotone: { ...DUOTONE, ...CUSTOM.duotone },
  fill: { ...FILL, ...CUSTOM.fill },
}

/** Strip the parts of an emoji that don't change what it is: variation selectors, skin tones, gender signs */
export const normalizeEmoji = (emoji: string): string =>
  `${emoji || ''}`
    .replace(/‍[♀♂]️?/g, '')
    .replace(/[︎️]/g, '')
    .replace(/[\u{1F3FB}-\u{1F3FF}]/gu, '')
    .trim()

const EMOJI_MAP: Record<string, string> = {}
Object.entries(catalog.emoji as Record<string, string>).forEach(([emoji, name]) => {
  EMOJI_MAP[normalizeEmoji(emoji)] = name
})

export const hasIcon = (name?: string): boolean => !!name && !!REGISTRY.duotone[name]

/**
 * The icon name for a stored emoji value: "icon:sneeze" → "sneeze", "🤧" → "sneeze".
 * Multi-emoji values use their first emoji. Undefined when there's no good match.
 */
export const iconFor = (value?: string | null): string | undefined => {
  if (!value) return undefined
  const v = `${value}`.trim()
  if (v.startsWith(ICON_PREFIX)) {
    const name = v.slice(ICON_PREFIX.length)
    return hasIcon(name) ? name : undefined
  }
  const norm = normalizeEmoji(v)
  if (EMOJI_MAP[norm]) return EMOJI_MAP[norm]
  // First grapheme of a multi-emoji string like "🔥🔥"
  const first = [...norm][0]
  return first && EMOJI_MAP[first] ? EMOJI_MAP[first] : undefined
}

export const iconValue = (name: string): string => `${ICON_PREFIX}${name}`

export const isIconValue = (value?: string | null): boolean => `${value || ''}`.startsWith(ICON_PREFIX)

export const iconMarkup = (name: string, weight: IconWeight = 'duotone'): string =>
  REGISTRY[weight][name] || REGISTRY.duotone[name] || ''

/** Icons offered in the tracker icon picker, by group */
export const pickerGroups: Array<{ label: string; icons: Array<string> }> = Object.entries(
  catalog.pickerGroups as Record<string, Array<string>>
).map(([label, icons]) => ({ label, icons: icons.filter(hasIcon) }))

export const pickerIcons: Array<string> = pickerGroups.flatMap((g) => g.icons)

/** Words people might search for an icon by, beyond its own name */
const SYNONYMS: Record<string, string> = {
  sneeze: 'allergy cold sick nose achoo tissue',
  virus: 'sick covid flu germ',
  thermometer: 'fever temperature sick',
  pill: 'medicine meds tablet vitamin',
  drop: 'water hydrate',
  'moon-stars': 'sleep night nap',
  bed: 'sleep nap rest',
  'beer-stein': 'alcohol drink',
  wine: 'alcohol drink',
  coffee: 'caffeine espresso',
  'person-simple-walk': 'steps',
  'person-simple-run': 'exercise jog',
  barbell: 'gym workout lift',
  smiley: 'happy mood',
  'smiley-sad': 'sad mood cry',
  toilet: 'bathroom pee poop',
  'toilet-paper': 'bathroom poop',
  heartbeat: 'pulse heart rate',
  'currency-dollar': 'money spend',
}

export const searchIcons = (query: string): Array<string> => {
  const q = `${query || ''}`.toLowerCase().trim()
  if (!q) return pickerIcons
  return pickerIcons.filter((name) => `${name.replace(/-/g, ' ')} ${SYNONYMS[name] || ''}`.includes(q))
}

export const randomIconValue = (): string =>
  iconValue(pickerIcons[Math.floor(Math.random() * pickerIcons.length)] || 'sparkle')
