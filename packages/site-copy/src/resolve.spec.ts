import { describe, expect, it } from 'vitest'
import {
  CONCERTS_COPY,
  EPK_COPY,
  MERCH_COPY,
  PRIVACY_COPY,
  RELEASES_COPY,
  copyFieldsFor,
  copyGroupsFor,
  defaultFor,
  defineCopy,
  fillCopy,
  MODULE_COPY,
  resolveCopy,
  resolveCountedCopy,
  POSTS_COPY,
  SITE_COPY,
  WELCOME_COPY,
} from './index'

const FIELDS = defineCopy([
  { key: 'title', label: 'Title', group: 'Header', defaults: { en: 'Shows', pl: 'Koncerty' } },
  { key: 'lead', label: 'Lead', group: 'Header', defaults: { en: 'English only' } },
  { key: 'badge', label: 'Badge', group: 'Hero', defaults: { en: '', pl: '' } },
])

describe('resolveCopy', () => {
  it('returns the locale default when nothing is overridden', () => {
    const t = resolveCopy(FIELDS, 'pl', {})
    expect(t.title).toBe('Koncerty')
  })

  it('prefers a non-empty override', () => {
    const t = resolveCopy(FIELDS, 'pl', { title: 'Gigi' })
    expect(t.title).toBe('Gigi')
  })

  it('treats whitespace-only overrides as absent', () => {
    // A stray space in the admin must not blank a heading.
    const t = resolveCopy(FIELDS, 'en', { title: '   ' })
    expect(t.title).toBe('Shows')
  })

  it('ignores non-string overrides', () => {
    const t = resolveCopy(FIELDS, 'en', { title: 42, lead: null })
    expect(t.title).toBe('Shows')
    expect(t.lead).toBe('English only')
  })

  it('falls back to en for a locale with no default of its own', () => {
    // The registry, not a scan of other locales, decides the fallback —
    // and a third language must not blank every string.
    const t = resolveCopy(FIELDS, 'pl', {})
    expect(t.lead).toBe('English only')
    expect(resolveCopy(FIELDS, 'de', {}).title).toBe('Shows')
  })

  it('keeps an empty default empty — "hidden until written"', () => {
    expect(resolveCopy(FIELDS, 'en', {}).badge).toBe('')
    expect(resolveCopy(FIELDS, 'en', { badge: 'NEW' }).badge).toBe('NEW')
  })

  it("uses the other locale's value only where this locale has no default", () => {
    // The chain-resolved bag says the band wrote both fields in the other
    // language. The heading has a default here, so that default wins; the
    // badge has none, so the other language's text is better than nothing.
    const fallback = { title: 'Koncerty', badge: 'NOWOŚĆ' }
    const t = resolveCopy(FIELDS, 'en', {}, fallback)
    expect(t.title).toBe('Shows')
    expect(t.badge).toBe('NOWOŚĆ')
    // An own-locale value still beats the chained one.
    expect(resolveCopy(FIELDS, 'en', { badge: 'NEW' }, fallback).badge).toBe('NEW')
  })

  it('tolerates a missing settings bag', () => {
    // An API predating the settings migration omits the bag entirely.
    expect(resolveCopy(FIELDS, 'en', undefined).title).toBe('Shows')
    expect(resolveCopy(FIELDS, 'en', null).title).toBe('Shows')
  })

  it('emits every key, and only the registry keys', () => {
    const t = resolveCopy(FIELDS, 'en', { stray: 'x' })
    expect(Object.keys(t).sort()).toEqual(['badge', 'lead', 'title'])
  })
})

describe('clip copy', () => {
  it('has a label for every preset category on the site module', () => {
    const t = resolveCopy(SITE_COPY, 'pl')
    expect(t.clipCategoryLive).toBe('Na żywo')
    expect(t.clipCategoryStudio).toBe('Studio')
    expect(t.clipCategoryBackstage).toBe('Za kulisami')
    expect(t.clipCategoryInterview).toBe('Wywiad')
    expect(t.clipCategoryOther).toBe('Inne')
  })
  it('has the concert page clips heading', () => {
    expect(resolveCopy(CONCERTS_COPY, 'en').clipsTitle).toBe('Videos from this show')
  })
  it('has a clips heading on the release, merch and EPK pages', () => {
    expect(resolveCopy(RELEASES_COPY, 'en').clipsTitle).toBe('Videos')
    expect(resolveCopy(MERCH_COPY, 'pl').clipsTitle).toBe('Nagrania')
    expect(resolveCopy(EPK_COPY, 'pl').clips).toBe('Nagrania')
  })
})

describe('defaultFor', () => {
  it('reads the locale default, falling back to en', () => {
    expect(defaultFor(FIELDS[0], 'pl')).toBe('Koncerty')
    expect(defaultFor(FIELDS[1], 'pl')).toBe('English only')
  })
})

describe('resolveCountedCopy', () => {
  const HEADS = defineCopy([
    { key: 'clips', label: 'Videos', group: 'Page', defaults: { en: 'Videos', pl: 'Nagrania' } },
    { key: 'clipsOne', label: 'Videos: one', group: 'Page', defaults: { en: 'Video', pl: 'Nagranie' } },
  ])

  it('is singular over exactly one item and plural over any other count', () => {
    expect(resolveCountedCopy(HEADS, 'en', 'clips', 1)).toBe('Video')
    expect(resolveCountedCopy(HEADS, 'pl', 'clips', 1)).toBe('Nagranie')
    for (const n of [0, 2, 5]) expect(resolveCountedCopy(HEADS, 'en', 'clips', n)).toBe('Videos')
  })

  it('prints the band\'s singular over one item', () => {
    expect(resolveCountedCopy(HEADS, 'en', 'clips', 1, { clips: 'Watch', clipsOne: 'One to watch' })).toBe('One to watch')
    expect(resolveCountedCopy(HEADS, 'en', 'clips', 1, { clipsOne: 'One to watch' })).toBe('One to watch')
  })

  it('keeps the band\'s own heading over one item when they wrote no singular', () => {
    // Their wording replaced the plural; the singular *default* is not theirs.
    expect(resolveCountedCopy(HEADS, 'en', 'clips', 1, { clips: 'Watch us live' })).toBe('Watch us live')
    expect(resolveCountedCopy(HEADS, 'en', 'clips', 1, { clips: 'Watch us live', clipsOne: '  ' })).toBe('Watch us live')
  })

  it('ignores the other language\'s override, as resolveCopy does', () => {
    expect(resolveCountedCopy(HEADS, 'en', 'clips', 1, {}, { clips: 'Nagrania zespołu' })).toBe('Video')
  })

  const UNITS = defineCopy([
    { key: 'photos', label: 'photos', group: 'Page', defaults: { en: 'photos', pl: 'zdjęć' } },
    { key: 'photosOne', label: 'photos: one', group: 'Page', defaults: { en: 'photo', pl: 'zdjęcie' } },
    { key: 'photosFew', label: 'photos: few', group: 'Page', defaults: { en: 'photos', pl: 'zdjęcia' } },
  ])

  it('gives Polish its three forms, by the last digits and not the size', () => {
    const pl = (n: number) => resolveCountedCopy(UNITS, 'pl', 'photos', n)
    expect(pl(1)).toBe('zdjęcie')
    for (const n of [2, 3, 4, 22, 23, 24, 102]) expect(pl(n), String(n)).toBe('zdjęcia')
    for (const n of [0, 5, 11, 12, 13, 14, 21, 25, 100, 112]) expect(pl(n), String(n)).toBe('zdjęć')
  })

  it('never picks the Few form in English', () => {
    const en = (n: number) => resolveCountedCopy(UNITS, 'en', 'photos', n)
    expect(en(1)).toBe('photo')
    for (const n of [0, 2, 3, 4, 5, 22]) expect(en(n), String(n)).toBe('photos')
  })

  it('a heading with no Few sibling stays plural for 2–4 in Polish', () => {
    for (const n of [2, 3, 4]) expect(resolveCountedCopy(HEADS, 'pl', 'clips', n)).toBe('Nagrania')
  })

  it('keeps the band\'s own unit for every count when they wrote no sibling', () => {
    expect(resolveCountedCopy(UNITS, 'pl', 'photos', 3, { photos: 'fot.' })).toBe('fot.')
    expect(resolveCountedCopy(UNITS, 'pl', 'photos', 3, { photos: 'fot.', photosFew: 'fotki' })).toBe('fotki')
  })

  it('falls back to "exactly one" for a locale tag Intl does not know', () => {
    expect(resolveCountedCopy(UNITS, 'not a tag', 'photos', 1)).toBe('photo')
    expect(resolveCountedCopy(UNITS, 'not a tag', 'photos', 3)).toBe('photos')
  })

  it('reads the real registry: a post\'s lone video', () => {
    expect(resolveCountedCopy(POSTS_COPY, 'en', 'clipsTitle', 1)).toBe('Video')
    expect(resolveCountedCopy(POSTS_COPY, 'en', 'clipsTitle', 2)).toBe('Videos')
  })
})

describe('the singular fields', () => {
  it.each(Object.keys(MODULE_COPY))('%s: every <key>One sits right after its plural, in the same group', slug => {
    const fields = copyFieldsFor(slug)
    fields.forEach((field, i) => {
      if (!field.key.endsWith('One')) return
      const plural = fields[i - 1]
      expect(plural?.key, field.key).toBe(field.key.slice(0, -3))
      expect(field.group, field.key).toBe(plural.group)
      // Singular in at least one language ("upcoming" has one English form).
      expect([field.defaults.en, field.defaults.pl], field.key).not.toEqual([plural.defaults.en, plural.defaults.pl])
    })
  })

  it.each(Object.keys(MODULE_COPY))('%s: every <key>Few follows its <key>One, differs in Polish, and repeats the English plural', slug => {
    const fields = copyFieldsFor(slug)
    fields.forEach((field, i) => {
      if (!field.key.endsWith('Few')) return
      const base = field.key.slice(0, -3)
      expect(fields[i - 1]?.key, field.key).toBe(`${base}One`)
      expect(fields[i - 2]?.key, field.key).toBe(base)
      expect(field.defaults.en, field.key).toBe(fields[i - 2].defaults.en)
      expect(field.defaults.pl, field.key).not.toBe(fields[i - 2].defaults.pl)
      expect(field.defaults.pl, field.key).not.toBe(fields[i - 1].defaults.pl)
    })
  })
})

describe('fillCopy', () => {
  it('substitutes known tokens and leaves unknown ones visible', () => {
    expect(fillCopy('{n} left of {total}', { n: 3 })).toBe('3 left of {total}')
  })
})

describe('the registry', () => {
  const slugs = Object.keys(MODULE_COPY)

  it('covers every module the public site reads copy for', () => {
    expect(slugs).toEqual(expect.arrayContaining([
      'about', 'concerts', 'contact', 'epk', 'footer', 'home', 'merch',
      'newsletter', 'photos', 'posts', 'press', 'privacy', 'releases', 'site', 'tech-rider', 'videos',
    ]))
  })

  it.each(slugs)('%s: keys are unique and every field has an en default', slug => {
    const fields = copyFieldsFor(slug)
    const keys = fields.map(f => f.key)
    expect(new Set(keys).size).toBe(keys.length)
    for (const field of fields) {
      expect(typeof field.defaults.en, `${slug}.${field.key}`).toBe('string')
      expect(field.label.length, `${slug}.${field.key} label`).toBeGreaterThan(0)
      expect(field.group.length, `${slug}.${field.key} group`).toBeGreaterThan(0)
    }
  })

  it.each(slugs)('%s: no default exceeds the field cap or the server cap', slug => {
    for (const field of copyFieldsFor(slug)) {
      for (const [locale, text] of Object.entries(field.defaults)) {
        expect(text.length, `${slug}.${field.key}.${locale}`).toBeLessThanOrEqual(field.maxLength ?? 2000)
        expect(text.length).toBeLessThanOrEqual(2000)
      }
    }
  })

  it('keeps the keys the band already saved overrides under', () => {
    // These predate the registry and are what `website_modules.settings`
    // rows in production hold. Renaming one silently drops the saved text.
    const contact = copyFieldsFor('contact').map(f => f.key)
    expect(contact).toEqual(expect.arrayContaining([
      'title', 'kicker', 'lead', 'reply_time_label', 'booking_note', 'press_note', 'general_note',
    ]))
    const footer = copyFieldsFor('footer').map(f => f.key)
    expect(footer).toEqual(expect.arrayContaining([
      'tagline', 'booking_title', 'booking_text', 'follow_title', 'rights',
    ]))
    for (const page of ['about', 'concerts', 'releases', 'posts', 'photos', 'videos', 'press', 'merch', 'epk', 'newsletter']) {
      expect(copyFieldsFor(page).map(f => f.key), page).toEqual(expect.arrayContaining(['title', 'lead']))
    }
  })

  it('groups fields in first-appearance order', () => {
    const groups = copyGroupsFor('concerts')
    expect(groups[0]?.group).toBe('Page header')
    expect(groups.flatMap(g => g.fields).length).toBe(copyFieldsFor('concerts').length)
  })

  it('returns nothing for an unknown module', () => {
    expect(copyFieldsFor('nope')).toEqual([])
    expect(copyGroupsFor('nope')).toEqual([])
  })

  it('retired the file-era rider keys when the EPK started linking the rider page', () => {
    // 2026-09-21: the press kit links /rider/{token}, which carries the stage
    // plot, so the separate stage-plot rows and the About press cards went.
    // See docs/superpowers/specs/2026-09-21-epk-tech-rider-link-design.md.
    const about = copyFieldsFor('about').map(f => f.key)
    for (const key of ['rider', 'riderSub', 'stagePlot', 'stagePlotSub', 'download']) {
      expect(about, key).not.toContain(key)
    }
    const contact = copyFieldsFor('contact').map(f => f.key)
    expect(contact).not.toContain('epkStagePlot')
    expect(contact).not.toContain('epkStagePlotMeta')
    expect(contact).toEqual(expect.arrayContaining(['riderTitle', 'riderSub', 'riderCta', 'epkRider', 'epkRiderMeta']))
    const epkRider = copyFieldsFor('contact').find(f => f.key === 'epkRider')!
    expect(defaultFor(epkRider, 'en')).toBe('Tech rider & stage plot')
    expect(defaultFor(epkRider, 'pl')).toBe('Rider techniczny i plan sceny')
  })

  it('registers the welcome screen copy with filled en and pl defaults', () => {
    expect(copyFieldsFor('welcome')).toBe(WELCOME_COPY)
    expect(WELCOME_COPY.map(f => f.key)).toEqual([
      'heading', 'intro', 'gigsTitle', 'gigsNearTitle', 'newsTitle',
      'newsletterTitle', 'newsletterBody', 'newsletterPlaceholder', 'newsletterSubmit',
      'newsletterSending', 'newsletterDone', 'newsletterError',
      'accountTitle', 'accountBody', 'accountPlaceholder', 'accountSubmit',
      'accountSending', 'accountDone', 'accountError', 'enter', 'close',
    ])
    expect(copyGroupsFor('welcome').map(g => g.group)).toEqual(
      ['Intro', 'Gigs', 'News', 'Newsletter', 'Account', 'Buttons'],
    )
    for (const f of WELCOME_COPY) {
      expect(defaultFor(f, 'en'), `${f.key} en`).not.toBe('')
      expect(defaultFor(f, 'pl'), `${f.key} pl`).not.toBe('')
    }
  })

  it('keeps the pinned privacy keys and adds the consent card ones', () => {
    const keys = PRIVACY_COPY.map(f => f.key)
    expect(keys).toEqual(expect.arrayContaining([
      'bannerBody', 'bannerAccept', 'bannerReject', 'bannerLink',
      'bannerTitle', 'locationHeading', 'locationBody',
    ]))
    const get = (k: string) => PRIVACY_COPY.find(f => f.key === k)!
    expect(defaultFor(get('bannerAccept'), 'en')).toBe('Allow')
    expect(defaultFor(get('bannerReject'), 'pl')).toBe('Nie, dziękuję')
    expect(get('bannerTitle').group).toBe('Cookie banner')
    expect(get('locationBody').group).toBe('Policy page')
  })
})
