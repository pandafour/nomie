import { describe, expect, it } from 'vitest'
import catalog from './icon-catalog.json'
import library from '../../domains/library/all-individual-trackers.json'
import appConfig from '../../config/appConfig'
import { iconFor, iconMarkup, pickerIcons, searchIcons } from './app-icons'

describe('app icons', () => {
  it('resolves icon values and emoji', () => {
    expect(iconFor('🤧')).toBe('sneeze')
    expect(iconFor('👻')).toBe('ghost')
    expect(iconFor('icon:bed')).toBe('bed')
    expect(iconFor('icon:not-a-real-icon')).toBe(undefined)
    expect(iconFor('☕️')).toBe('coffee') // with variation selector
    expect(iconFor('🤽🏻‍♂️')).toBe('person-simple-swim') // skin tone + gender
    expect(iconFor('🔥🔥')).toBe('fire') // first of several
    expect(iconFor('zzz')).toBe(undefined)
    expect(iconFor(undefined)).toBe(undefined)
  })

  it('has artwork for everything it names', () => {
    const named = new Set([...pickerIcons, ...catalog.ui, ...Object.values(catalog.emoji)])
    named.forEach((name) => {
      expect(iconMarkup(name, 'duotone'), name).not.toBe('')
      expect(iconMarkup(name, 'fill'), name).not.toBe('')
    })
  })

  it('covers every tracker in the built-in library and every score', () => {
    const missing = (library as any).trackables
      .map((t: any) => t.tracker?.emoji)
      .filter((e: string) => e && !iconFor(e))
    expect(missing).toEqual([])
    appConfig.positivity.forEach((p) => expect(iconFor(p.emoji), p.label).toBeTruthy())
  })

  it('searches by name and by meaning', () => {
    expect(searchIcons('sneeze')).toContain('sneeze')
    expect(searchIcons('allergy')).toContain('sneeze')
    expect(searchIcons('sleep')).toContain('bed')
    expect(searchIcons('')).toEqual(pickerIcons)
  })
})
