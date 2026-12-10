/**
 * The repo's CHANGELOG.md, parsed for the admin's "What's new" page.
 *
 * The file is written for the band, in plain language, so the page shows it
 * as it is. It is parsed into data rather than rendered as HTML: the admin
 * forbids v-html on anything unsanitised (app/CLAUDE.md), and the file uses
 * only a small, regular subset of Markdown — release headings, section
 * headings, bullets (some nested), and inline bold, italics, code and links.
 *
 * Pure and dependency-free: vite.config.ts imports changelogEntryCount() at
 * build time, and vitest runs this in `node`.
 */

export type InlinePart =
  | { kind: 'text'; text: string }
  | { kind: 'strong'; text: string }
  | { kind: 'em'; text: string }
  | { kind: 'code'; text: string }
  | { kind: 'link'; text: string; href: string }

export interface ChangelogItem {
  parts: InlinePart[]
  /** False for a plain paragraph line under a section, rather than a bullet. */
  bullet: boolean
  children: ChangelogItem[]
}

export interface ChangelogSection {
  /** As written: usually Added, Changed, Fixed, Removed or Security. */
  heading: string
  items: ChangelogItem[]
}

export interface ChangelogRelease {
  /** `Unreleased`, or a version such as `0.7.1`. */
  version: string
  /** ISO date, YYYY-MM-DD. */
  date: string
  /** The parenthesised summary, e.g. "admin menu grouped by task"; null on a bare version heading. */
  title: string | null
  sections: ChangelogSection[]
}

// `## [Unreleased] — 2026-12-10 (admin menu grouped by task)`, `## [0.7.1] - 2026-08-20`,
// and one older `## [Unreleased] — 2026-09-03 21:44` (the time is dropped).
const RELEASE = /^## \[([^\]]+)\]\s*[—–-]\s*(\d{4}-\d{2}-\d{2})(?:\s+\d{1,2}:\d{2})?\s*(?:\((.*)\))?\s*$/
const SECTION = /^### (.+?)\s*$/
const BULLET = /^(\s*)- (.*)$/
const INLINE = /`([^`]+)`|\*\*(.+?)\*\*|\*([^*\s][^*]*?)\*|\[([^\]]+)\]\(([^)\s]+)\)/g

/** Bold, italics, code and links; anything else is text. Only http(s) links stay links. */
export function parseInline(source: string): InlinePart[] {
  const parts: InlinePart[] = []
  let last = 0
  for (const m of source.matchAll(INLINE)) {
    const at = m.index ?? 0
    if (at > last) parts.push({ kind: 'text', text: source.slice(last, at) })
    if (m[1] !== undefined) parts.push({ kind: 'code', text: m[1] })
    else if (m[2] !== undefined) parts.push({ kind: 'strong', text: m[2] })
    else if (m[3] !== undefined) parts.push({ kind: 'em', text: m[3] })
    else if (m[4] !== undefined && m[5] !== undefined) {
      parts.push(/^https?:\/\//.test(m[5]) ? { kind: 'link', text: m[4], href: m[5] } : { kind: 'text', text: m[4] })
    }
    last = at + m[0].length
  }
  if (last < source.length) parts.push({ kind: 'text', text: source.slice(last) })
  return parts
}

export function parseChangelog(markdown: string): ChangelogRelease[] {
  const releases: ChangelogRelease[] = []
  let release: ChangelogRelease | null = null
  let section: ChangelogSection | null = null
  // Raw text per item, joined across continuation lines, parsed inline at the end.
  const raw = new Map<ChangelogItem, string>()
  let lastItem: ChangelogItem | null = null

  const ensureSection = (r: ChangelogRelease): ChangelogSection => {
    if (!section) {
      section = { heading: '', items: [] }
      r.sections.push(section)
    }
    return section
  }

  for (const line of markdown.split(/\r?\n/)) {
    const rel = RELEASE.exec(line)
    if (rel) {
      release = { version: rel[1], date: rel[2], title: rel[3]?.trim() || null, sections: [] }
      releases.push(release)
      section = null
      lastItem = null
      continue
    }
    if (!release) continue // the file's preamble

    const sec = SECTION.exec(line)
    if (sec) {
      section = { heading: sec[1], items: [] }
      release.sections.push(section)
      lastItem = null
      continue
    }
    if (!line.trim()) { lastItem = null; continue }

    const bullet = BULLET.exec(line)
    if (bullet) {
      const item: ChangelogItem = { parts: [], bullet: true, children: [] }
      raw.set(item, bullet[2])
      const items = ensureSection(release).items
      const parent = items[items.length - 1]
      if (bullet[1].length > 0 && parent) parent.children.push(item)
      else items.push(item)
      lastItem = item
      continue
    }
    if (lastItem && /^\s/.test(line)) {
      raw.set(lastItem, `${raw.get(lastItem) ?? ''} ${line.trim()}`)
      continue
    }
    const para: ChangelogItem = { parts: [], bullet: false, children: [] }
    raw.set(para, line.trim())
    ensureSection(release).items.push(para)
    lastItem = para
  }

  for (const [item, text] of raw) item.parts = parseInline(text)
  return releases
}

/**
 * How many entries the file holds: the "What's new" dot's marker.
 *
 * A count, not the newest date: the file often has several entries on one
 * day, and a date marker would stay "seen" for every entry added after the
 * user's visit that day. Entries are only ever added, so the count grows with
 * each one.
 */
export function changelogEntryCount(markdown: string): number {
  return markdown.split(/\r?\n/).filter(line => RELEASE.test(line)).length
}

/** Whether the file has entries the user has not seen; `lastSeen` is the stored count, if any. */
export function hasUnseenChanges(count: number, lastSeen: string | null): boolean {
  if (count <= 0) return false
  const seen = lastSeen === null ? NaN : Number(lastSeen)
  return !Number.isInteger(seen) || count > seen
}
