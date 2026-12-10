import { describe, expect, it } from 'vitest'
import en from '@/i18n/en'
import pl from '@/i18n/pl'
import { NAV_GROUPS, groupForPath, isGroupOpen, parseFoldedGroups, switchedOffItems, visibleNav, type NavGroupId } from './adminNav'

const toUrl = (segment: string): string => `/admin/${segment}`

function resolve(catalogue: unknown, key: string): unknown {
  return key.split('.').reduce<unknown>(
    (node, part) => (node && typeof node === 'object' ? (node as Record<string, unknown>)[part] : undefined),
    catalogue,
  )
}

const ids = (groups: { id: NavGroupId }[]): NavGroupId[] => groups.map(g => g.id)
const paths = (groups: { items: readonly { path: string }[] }[]): string[] => groups.flatMap(g => g.items.map(i => i.path))

describe('admin nav config', () => {
  // `$t(item.labelKey)` is a dynamic key, which scripts/check-i18n-keys.mjs
  // cannot see. This is what catches a typo there.
  it('resolves every label to a string in both catalogues', () => {
    const keys = NAV_GROUPS.flatMap(g => [g.labelKey, ...g.items.map(i => i.labelKey)])
    for (const key of keys) {
      expect(typeof resolve(en, key), `en: ${key}`).toBe('string')
      expect(typeof resolve(pl, key), `pl: ${key}`).toBe('string')
    }
  })

  it('links each screen exactly once', () => {
    const all = paths([...NAV_GROUPS])
    expect(new Set(all).size).toBe(all.length)
  })

  it('keeps everything a gig needs in one group', () => {
    const shows = NAV_GROUPS.find(g => g.id === 'shows')
    expect(shows?.items.map(i => i.path)).toEqual(
      expect.arrayContaining(['concerts', 'setlists', 'tech-rider', 'band-calendar', 'door']),
    )
  })

  it('files the pick-from lists under settings', () => {
    const settings = NAV_GROUPS.find(g => g.id === 'settings')?.items.map(i => i.path)
    expect(settings).toEqual(expect.arrayContaining(['venues', 'bands', 'tags', 'instruments']))
  })

  it('puts posts first, under news', () => {
    expect(NAV_GROUPS.find(g => g.id === 'content')?.items[0]?.path).toBe('posts')
  })
})

describe('visibleNav', () => {
  it('shows an admin every group except the member corner', () => {
    const groups = visibleNav(NAV_GROUPS, { role: 'admin', isSuperadmin: true })
    expect(ids(groups)).toEqual(['content', 'shows', 'band', 'website', 'settings'])
    expect(paths(groups)).toContain('fan-accounts')
  })

  it('shows a member only their own screens', () => {
    const groups = visibleNav(NAV_GROUPS, { role: 'member', isSuperadmin: undefined })
    expect(paths(groups)).toEqual(['my-profile', 'my-setups'])
  })

  it('shows a publisher only posts', () => {
    expect(paths(visibleNav(NAV_GROUPS, { role: 'publisher', isSuperadmin: undefined }))).toEqual(['posts'])
  })

  it('shows nothing before the user is known', () => {
    expect(visibleNav(NAV_GROUPS, { role: undefined, isSuperadmin: undefined })).toEqual([])
  })

  it('hides the newsletter only on an explicit non-superadmin', () => {
    const has = (isSuperadmin: boolean | undefined): boolean =>
      paths(visibleNav(NAV_GROUPS, { role: 'admin', isSuperadmin })).includes('newsletter')
    expect(has(true)).toBe(true)
    expect(has(undefined)).toBe(true)
    expect(has(false)).toBe(false)
  })
})

describe('website module switches', () => {
  const admin = { role: 'admin', isSuperadmin: true }

  it('hides a screen whose module is switched off', () => {
    const groups = visibleNav(NAV_GROUPS, admin, { merch: false, newsletter: false })
    expect(paths(groups)).not.toContain('shop')
    expect(paths(groups)).not.toContain('newsletter')
    expect(paths(groups)).toContain('posts')
  })

  it('shows everything while the switches are unknown or on', () => {
    expect(paths(visibleNav(NAV_GROUPS, admin, {}))).toContain('shop')
    expect(paths(visibleNav(NAV_GROUPS, admin, { merch: true }))).toContain('shop')
  })

  // Concert and news pages still show linked clips and albums with these
  // modules off, so their editors must stay reachable.
  // Comments: its page is where comments are switched back on and where the
  // already-posted ones are moderated.
  it('never hides videos, photos, concerts, the rider or comments', () => {
    const allOff = { videos: false, photos: false, concerts: false, 'tech-rider': false, releases: false, comments: false }
    expect(paths(visibleNav(NAV_GROUPS, admin, allOff))).toEqual(expect.arrayContaining(['clips', 'photos', 'concerts', 'tech-rider', 'releases', 'comments']))
  })

  it('lists what it hid, for the note under the menu', () => {
    const off = switchedOffItems(NAV_GROUPS, admin, { merch: false, press: false, comments: false })
    expect(off.map(i => i.path)).toEqual(['shop', 'press-releases'])
  })

  it('does not list a screen the viewer could not see anyway', () => {
    expect(switchedOffItems(NAV_GROUPS, { role: 'admin', isSuperadmin: false }, { newsletter: false })).toEqual([])
    expect(switchedOffItems(NAV_GROUPS, { role: 'publisher', isSuperadmin: undefined }, { merch: false })).toEqual([])
  })
})

describe('groupForPath', () => {
  it.each([
    ['/admin/posts', 'content'],
    ['/admin/shop', 'content'],
    ['/admin/setlists', 'shows'],
    ['/admin/concerts/5/tickets', 'shows'],
    ['/admin/press-releases', 'band'],
    ['/admin/assistant/settings', 'settings'],
    ['/admin/hero-images', 'website'],
  ] as const)('%s belongs to %s', (path, group) => {
    expect(groupForPath(NAV_GROUPS, path, toUrl)).toBe(group)
  })

  it('matches whole segments, not prefixes', () => {
    expect(groupForPath(NAV_GROUPS, '/admin/tour', toUrl)).toBeNull()
    expect(groupForPath(NAV_GROUPS, '/admin/postsx', toUrl)).toBeNull()
  })

  it('gives the dashboard no group', () => {
    expect(groupForPath(NAV_GROUPS, '/admin', toUrl)).toBeNull()
  })
})

describe('parseFoldedGroups', () => {
  it('folds nothing on a first visit', () => {
    expect([...parseFoldedGroups(null)]).toEqual([])
  })

  it('keeps what the user folded', () => {
    expect([...parseFoldedGroups(['settings', 'website'])]).toEqual(['settings', 'website'])
  })

  it('ignores whatever else localStorage holds', () => {
    expect([...parseFoldedGroups(['pageconfig', 42, 'band'])]).toEqual(['band'])
    expect([...parseFoldedGroups({ band: true })]).toEqual([])
  })
})

describe('isGroupOpen', () => {
  const folded = new Set<NavGroupId>(['settings', 'website'])

  it('draws a folded group closed and the rest open', () => {
    expect(isGroupOpen('settings', folded, null, false)).toBe(false)
    expect(isGroupOpen('shows', folded, null, false)).toBe(true)
  })

  it('draws the active group open even when it is saved as folded', () => {
    expect(isGroupOpen('settings', folded, 'settings', false)).toBe(true)
  })

  it('lets the user fold the active group on the page itself', () => {
    expect(isGroupOpen('settings', folded, 'settings', true)).toBe(false)
  })

  // The review finding: landing on /admin/tags used to unfold Settings in the
  // saved set, so the next fold anywhere else erased the user's own fold.
  it('leaves the saved folds alone when a page shows its group', () => {
    const before = [...folded]
    isGroupOpen('settings', folded, 'settings', false)
    expect([...folded]).toEqual(before)
  })
})
