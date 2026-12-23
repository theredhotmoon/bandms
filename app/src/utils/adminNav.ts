/**
 * The admin sidebar, as data.
 *
 * The menu used to be ~240 lines of hand-written <RouterLink>s grouped by what
 * kind of record each screen edits, with a second, hand-synced list of paths
 * per group for the "which group is active" logic. Getting a gig ready meant
 * opening three of those groups (Concerts under Shows, Setlists/Tech Rider/
 * Calendar under Your Band, Press/Pitch under Content), and the Shop sat in
 * "Settings" next to Tags.
 *
 * So the groups now follow what someone came to *do*: write news, run a show,
 * keep the band's own material current, shape the website, administer. One
 * list drives the rendering, the active-group logic and the spec, so the two
 * can no longer drift.
 *
 * Lives in utils, not a composable: vitest runs in `node` and useAuth reads
 * localStorage at import (app/CLAUDE.md).
 */

export type NavRole = 'admin' | 'member' | 'publisher'

/** One SVG per id, drawn by NavIcon.vue. */
export type NavIcon =
  | 'user' | 'setup' | 'music' | 'people' | 'disc' | 'video' | 'image' | 'calendar'
  | 'doc' | 'comment' | 'save' | 'pen' | 'mail' | 'date' | 'home' | 'pin' | 'qr'
  | 'bag' | 'bands' | 'tag' | 'note' | 'search' | 'clock' | 'grid' | 'help' | 'hero'
  | 'fans' | 'spark' | 'megaphone'

export interface NavItem {
  /** The adminUrl() segment, e.g. 'posts' → /admin/posts. */
  path: string
  /** Dotted key in the English catalogue; adminNav.spec.ts resolves every one. */
  labelKey: string
  icon: NavIcon
  roles: readonly NavRole[]
  /** Hidden when the signed-in user is explicitly not a superadmin. */
  superadminOnly?: boolean
  /**
   * The website module (Website Modules, `website_modules.slug`) this screen
   * only exists to serve. Switched off there, the screen leaves the menu.
   *
   * Set only where nothing else on the public site uses the screen's content
   * while the module is off. Videos and Photos are deliberately unset: a
   * concert or news page still shows its linked clips and albums with those
   * modules off, so hiding their editors would hide live content. Comments
   * is unset too: its page holds the comments on/off switch and the queue of
   * comments already posted, both needed most when comments are off.
   */
  module?: string
  testId?: string
}

export type NavGroupId = 'me' | 'content' | 'shows' | 'band' | 'website' | 'settings'

export interface NavGroup {
  id: NavGroupId
  labelKey: string
  items: readonly NavItem[]
}

const ADMIN = ['admin'] as const // i18n-ignore: role id, not copy

export const NAV_GROUPS: readonly NavGroup[] = [
  {
    // A member's own corner. Members see only this group.
    id: 'me',
    labelKey: 'shell.groups.me',
    items: [
      { path: 'my-profile', labelKey: 'shell.nav.myProfile', icon: 'user', roles: ['member'] }, // i18n-ignore: role id
      { path: 'my-setups', labelKey: 'shell.nav.mySetups', icon: 'setup', roles: ['member'] }, // i18n-ignore: role id
    ],
  },
  {
    // The everyday work: news first, then what hangs off it.
    id: 'content',
    labelKey: 'shell.groups.content',
    items: [
      { path: 'posts', labelKey: 'shell.nav.posts', icon: 'doc', roles: ['admin', 'publisher'] }, // i18n-ignore: role ids
      { path: 'comments', labelKey: 'shell.nav.comments', icon: 'comment', roles: ADMIN },
      { path: 'newsletter', labelKey: 'shell.nav.newsletter', icon: 'mail', roles: ADMIN, superadminOnly: true, testId: 'nav-newsletter', module: 'newsletter' },
      // The logbook of what was posted in which Facebook group. Not tied to a
      // website module: nothing of it is ever shown on the public site.
      { path: 'promotion', labelKey: 'shell.nav.promotion', icon: 'megaphone', roles: ADMIN, testId: 'nav-promotion' },
      { path: 'shop', labelKey: 'shell.nav.shop', icon: 'bag', roles: ADMIN, module: 'merch' },
      { path: 'authors', labelKey: 'shell.nav.authors', icon: 'people', roles: ADMIN },
    ],
  },
  {
    // Everything a gig needs, in the order you reach for it.
    id: 'shows',
    labelKey: 'shell.groups.shows',
    items: [
      { path: 'concerts', labelKey: 'shell.nav.concerts', icon: 'date', roles: ADMIN },
      { path: 'setlists', labelKey: 'shell.nav.setlists', icon: 'music', roles: ADMIN },
      { path: 'tech-rider', labelKey: 'shell.nav.techRider', icon: 'setup', roles: ADMIN },
      { path: 'band-calendar', labelKey: 'shell.nav.bandCalendar', icon: 'calendar', roles: ADMIN },
      { path: 'tours', labelKey: 'shell.nav.tours', icon: 'home', roles: ADMIN },
      { path: 'door', labelKey: 'shell.nav.door', icon: 'qr', roles: ADMIN },
    ],
  },
  {
    // Who the band is and what it has made — and the press kit built from it.
    id: 'band',
    labelKey: 'shell.groups.band',
    items: [
      { path: 'band-profile', labelKey: 'shell.nav.bandProfile', icon: 'note', roles: ADMIN },
      { path: 'band-members', labelKey: 'shell.nav.bandMembers', icon: 'people', roles: ADMIN },
      { path: 'releases', labelKey: 'shell.nav.releases', icon: 'disc', roles: ADMIN },
      { path: 'clips', labelKey: 'shell.nav.clips', icon: 'video', roles: ADMIN },
      { path: 'photos', labelKey: 'shell.nav.photos', icon: 'image', roles: ADMIN },
      { path: 'press-releases', labelKey: 'shell.nav.press', icon: 'save', roles: ADMIN, module: 'press' },
      { path: 'pitch', labelKey: 'shell.nav.pitch', icon: 'pen', roles: ADMIN },
    ],
  },
  {
    id: 'website',
    labelKey: 'shell.groups.website',
    items: [
      { path: 'website-modules', labelKey: 'shell.nav.websiteModules', icon: 'grid', roles: ADMIN },
      { path: 'hero-images', labelKey: 'shell.nav.heroImages', icon: 'hero', roles: ADMIN },
      { path: 'faqs', labelKey: 'shell.nav.faqs', icon: 'help', roles: ADMIN },
    ],
  },
  {
    id: 'settings',
    labelKey: 'shell.groups.settings',
    items: [
      { path: 'users', labelKey: 'shell.nav.users', icon: 'people', roles: ADMIN },
      { path: 'fan-accounts', labelKey: 'shell.nav.fanAccounts', icon: 'fans', roles: ADMIN },
      // Reference lists the forms pick from: venues and other bands feed a
      // concert's line-up, tags and instruments feed posts and setups.
      { path: 'venues', labelKey: 'shell.nav.venues', icon: 'pin', roles: ADMIN },
      { path: 'bands', labelKey: 'shell.nav.bands', icon: 'bands', roles: ADMIN },
      { path: 'tags', labelKey: 'shell.nav.tags', icon: 'tag', roles: ADMIN },
      { path: 'instruments', labelKey: 'shell.nav.instruments', icon: 'music', roles: ADMIN },
      { path: 'assistant', labelKey: 'shell.nav.assistant', icon: 'search', roles: ADMIN },
      { path: 'activity', labelKey: 'shell.nav.activity', icon: 'clock', roles: ADMIN },
    ],
  },
]

export interface NavViewer {
  role: string | undefined
  /** `false` only when the API said so; undefined (not yet known) shows the link. */
  isSuperadmin: boolean | undefined
}

/**
 * Website module switches, slug → enabled. Only an explicit `false` hides
 * anything: a missing slug, or the map not loaded yet, means on — the same
 * rule as `siteConfig.modules[slug] !== false` on the public site. Failing
 * open costs a link to a switched-off screen; failing closed would hide
 * screens whenever the modules request is slow or fails.
 */
export type ModuleSwitches = Readonly<Record<string, boolean>>

function mayAccess(item: NavItem, viewer: NavViewer): boolean {
  return (item.roles as readonly string[]).includes(viewer.role ?? '')
    && !(item.superadminOnly && viewer.isSuperadmin === false)
}

function switchedOff(item: NavItem, modules: ModuleSwitches): boolean {
  return item.module !== undefined && modules[item.module] === false
}

/** The groups and items this viewer may see; a group left empty is dropped. */
export function visibleNav(groups: readonly NavGroup[], viewer: NavViewer, modules: ModuleSwitches = {}): NavGroup[] {
  return groups
    .map(g => ({ ...g, items: g.items.filter(i => mayAccess(i, viewer) && !switchedOff(i, modules)) }))
    .filter(g => g.items.length > 0)
}

/**
 * The items this viewer would see but for a website module being off — what
 * the sidebar's "switched off" note lists, so a missing link is explained
 * rather than looking like a bug.
 */
export function switchedOffItems(groups: readonly NavGroup[], viewer: NavViewer, modules: ModuleSwitches): NavItem[] {
  return groups.flatMap(g => g.items.filter(i => mayAccess(i, viewer) && switchedOff(i, modules)))
}

/**
 * The group owning `path`. Segment-exact, not a bare prefix: '/admin/tour'
 * must not claim '/admin/tours', and '/admin/concerts/5/tickets' belongs to
 * Concerts.
 */
export function groupForPath(groups: readonly NavGroup[], path: string, toUrl: (segment: string) => string): NavGroupId | null {
  for (const g of groups) {
    for (const i of g.items) {
      const base = toUrl(i.path)
      if (path === base || path.startsWith(`${base}/`)) return g.id
    }
  }
  return null
}

/**
 * The groups the user folded, from whatever localStorage held.
 *
 * The menu remembers what was *folded*, not what is open, so a group nobody
 * folded is open — including on a first visit, and including a group that
 * only appears once the user's role has loaded.
 */
export function parseFoldedGroups(stored: unknown): Set<NavGroupId> {
  const known = new Set<string>(NAV_GROUPS.map(g => g.id))
  return new Set<NavGroupId>(
    Array.isArray(stored) ? stored.filter((v): v is NavGroupId => typeof v === 'string' && known.has(v)) : [],
  )
}

/**
 * Whether a group is drawn open.
 *
 * The group of the page being shown is open even when saved as folded, or
 * the active link would be hidden — but that is display only, never saved, so
 * landing on a page cannot erase a fold. `foldedHere` is the user folding the
 * active group on this page, which wins until they leave it.
 */
export function isGroupOpen(group: NavGroupId, folded: ReadonlySet<NavGroupId>, active: NavGroupId | null, foldedHere: boolean): boolean {
  if (group === active) return !foldedHere
  return !folded.has(group)
}
