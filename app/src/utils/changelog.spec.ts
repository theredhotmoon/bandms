import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { changelogEntryCount, hasUnseenChanges, parseChangelog, parseInline } from './changelog'

const SAMPLE = `# Changelog

All notable changes to this project will be documented in this file.

## [Unreleased] — 2026-12-10 (admin menu grouped by task)

### Changed
- **The admin menu is grouped.** See *Website modules*.
  It wraps onto a second line.
- Plain bullet with \`code\`.
  - A nested point.

### Added
- **Fan Accounts is in the menu.**

## [0.7.1] - 2026-08-20

### Fixed
- Read [the docs](https://example.com) or [this](javascript:alert(1)).
`

describe('parseChangelog', () => {
  const releases = parseChangelog(SAMPLE)

  it('reads each release heading', () => {
    expect(releases.map(r => [r.version, r.date, r.title])).toEqual([
      ['Unreleased', '2026-12-10', 'admin menu grouped by task'],
      ['0.7.1', '2026-08-20', null],
    ])
  })

  it('groups bullets under their section', () => {
    expect(releases[0].sections.map(s => [s.heading, s.items.length])).toEqual([['Changed', 2], ['Added', 1]])
  })

  it('joins a wrapped line onto its bullet', () => {
    const text = releases[0].sections[0].items[0].parts.map(p => p.text).join('')
    expect(text).toBe('The admin menu is grouped. See Website modules. It wraps onto a second line.')
  })

  it('nests an indented bullet under the one above', () => {
    expect(releases[0].sections[0].items[1].children[0].parts).toEqual([{ kind: 'text', text: 'A nested point.' }])
  })

  it('ignores the preamble', () => {
    expect(JSON.stringify(releases)).not.toContain('notable changes')
  })
})

describe('parseInline', () => {
  it('splits bold, italics and code from text', () => {
    expect(parseInline('**Bold.** then *italic* and `x`')).toEqual([
      { kind: 'strong', text: 'Bold.' },
      { kind: 'text', text: ' then ' },
      { kind: 'em', text: 'italic' },
      { kind: 'text', text: ' and ' },
      { kind: 'code', text: 'x' },
    ])
  })

  it('keeps only http(s) links as links', () => {
    expect(parseInline('[a](https://example.com) [b](javascript:alert(1))')).toEqual([
      { kind: 'link', text: 'a', href: 'https://example.com' },
      { kind: 'text', text: ' ' },
      { kind: 'text', text: 'b' },
      { kind: 'text', text: ')' },
    ])
  })

  it('leaves a lone asterisk alone', () => {
    expect(parseInline('5 * 3')).toEqual([{ kind: 'text', text: '5 * 3' }])
  })
})

describe('changelogEntryCount / hasUnseenChanges', () => {
  it('counts the entries', () => {
    expect(changelogEntryCount(SAMPLE)).toBe(2)
    expect(changelogEntryCount('no releases')).toBe(0)
  })

  it('flags entries added since the last visit', () => {
    expect(hasUnseenChanges(2, null)).toBe(true)
    expect(hasUnseenChanges(3, '2')).toBe(true)
    expect(hasUnseenChanges(2, '2')).toBe(false)
    expect(hasUnseenChanges(0, null)).toBe(false)
  })

  // The review finding: a date marker missed a second entry on the same day.
  it('flags a second entry on a day already seen', () => {
    const before = changelogEntryCount(SAMPLE)
    const after = changelogEntryCount(SAMPLE.replace('## [Unreleased] — 2026-12-10', '## [Unreleased] — 2026-12-10 (later)\n\n### Fixed\n- x\n\n## [Unreleased] — 2026-12-10'))
    expect(hasUnseenChanges(after, String(before))).toBe(true)
  })

  it('treats a garbled stored value as unseen', () => {
    expect(hasUnseenChanges(2, 'garbage')).toBe(true)
  })
})

// The real file, so a new entry written in a shape the parser misreads fails
// here rather than vanishing from the page.
describe('the repo CHANGELOG.md', () => {
  const md = readFileSync(fileURLToPath(new URL('../../../CHANGELOG.md', import.meta.url)), 'utf8')
  const releases = parseChangelog(md)

  it('parses every release heading', () => {
    expect(releases.length).toBe((md.match(/^## \[/gm) ?? []).length)
  })

  it('leaves no release empty', () => {
    for (const r of releases) expect(r.sections.flatMap(s => s.items).length, `${r.date} ${r.title}`).toBeGreaterThan(0)
  })

  it('leaves no Markdown markers in the text', () => {
    const texts = releases.flatMap(r => r.sections.flatMap(s => s.items.flatMap(i => [i, ...i.children])))
      .flatMap(i => i.parts.filter(p => p.kind === 'text').map(p => p.text))
    for (const t of texts) expect(t, t).not.toMatch(/\*\*/)
  })
})
