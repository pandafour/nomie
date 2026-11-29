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

// Hand-drawn for the sneeze tracker: a spray of droplets fanning out from one point,
// the same dots that ring the Today button during a fit. Not a face on purpose.
const sprayDots =
  '<circle cx="46" cy="128" r="26"/><circle cx="104" cy="88.9" r="17"/><circle cx="116" cy="128" r="17"/>' +
  '<circle cx="104" cy="167.1" r="17"/><circle cx="144.1" cy="45.7" r="14"/><circle cx="170.7" cy="99.2" r="14"/>' +
  '<circle cx="170.7" cy="156.8" r="14"/><circle cx="144.1" cy="210.3" r="14"/><circle cx="205.3" cy="36" r="11"/>' +
  '<circle cx="227.2" cy="96" r="11"/><circle cx="227.2" cy="160" r="11"/><circle cx="205.3" cy="220" r="11"/>'

const CUSTOM: Record<IconWeight, Record<string, string>> = {
  duotone: {
    sneeze: '<path d="M46,128 L177.8,17.4 A172,172 0 0 1 177.8,238.6 Z" opacity="0.2"/>' + sprayDots,
  },
  fill: {
    sneeze: sprayDots,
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
