import { describe, expect, it } from 'vitest'
import type { PromotionAnnouncement, PromotionGroup, PromotionPlacement } from '@/types/promotion'
import {
  announcementTotals, clearedByEdit, copyText, daysSince, fillFromPreview, groupScore, groupsInCountry, groupsInView, INTERNATIONAL, isWebUrl,
  joiningGroups, needsVersion, openUrl, placementRows, toCheck, usedCountries,
} from './promotion'

const group = (over: Partial<PromotionGroup> = {}): PromotionGroup => ({
  id: 1, name: 'Ska Fans PL', url: 'https://facebook.com/groups/skafans', countries: [], membership: 'member', join_requested_at: null, is_moderated: false, notes: null, archived: false,
  posts: 0, rejected: 0, some: 0, conversations: 0, leads: 0, clicks: 0, last_posted_at: null, ...over,
})

const placement = (over: Partial<PromotionPlacement> = {}): PromotionPlacement => ({
  id: 1, announcement_id: 1, group_id: 1, status: 'planned', body: null, post_url: null, go_url: 'https://band.test/go/abc12345',
  posted_at: null, live_at: null, checked_at: null, verdict: null, note: null, clicks: 0, due: false, ...over,
})

const announcement = (placements: PromotionPlacement[], over: Partial<PromotionAnnouncement> = {}): PromotionAnnouncement => ({
  id: 1, title: 'Gig 14 Feb', body: 'Come dance!', ai_rules: null, target_url: 'https://band.test/shows/krakow', archived: false,
  created_at: '2026-12-01T10:00:00Z', placements, ...over,
})

describe('placementRows', () => {
  it('joins each placement to its announcement and group', () => {
    const rows = placementRows([announcement([placement(), placement({ id: 2, group_id: 9 })])], [group()])
    expect(rows.map(r => r.group?.name)).toEqual(['Ska Fans PL', undefined])
    expect(rows[0].announcement.title).toBe('Gig 14 Feb')
  })
})

describe('toCheck', () => {
  it('lists approvals and due posts oldest first, and nothing else', () => {
    const rows = placementRows([announcement([
      placement({ id: 1, status: 'pending', posted_at: '2026-12-10T10:00:00Z' }),
      placement({ id: 2, status: 'pending', posted_at: '2026-12-05T10:00:00Z' }),
      placement({ id: 3, status: 'live', live_at: '2026-12-01T10:00:00Z', due: true }),
      placement({ id: 4, status: 'live', live_at: '2026-12-20T10:00:00Z' }),
      placement({ id: 5, status: 'planned' }),
      placement({ id: 6, status: 'rejected' }),
    ])], [group()])

    const { pending, due } = toCheck(rows)
    expect(pending.map(r => r.placement.id)).toEqual([2, 1])
    expect(due.map(r => r.placement.id)).toEqual([3])
  })
})

describe('openUrl', () => {
  it('opens the post once its link is known, the group until then', () => {
    const [waiting] = placementRows([announcement([placement()])], [group()])
    const [linked] = placementRows([announcement([placement({ post_url: 'https://facebook.com/groups/skafans/posts/1' })])], [group()])
    expect(openUrl(waiting)).toBe('https://facebook.com/groups/skafans')
    expect(openUrl(linked)).toBe('https://facebook.com/groups/skafans/posts/1')
  })
})

describe('copyText', () => {
  it('puts the counted link under the text', () => {
    const [row] = placementRows([announcement([placement()])], [group()])
    expect(copyText(row)).toBe('Come dance!\n\nhttps://band.test/go/abc12345')
  })

  it('is the text alone when the announcement points nowhere', () => {
    const [row] = placementRows([announcement([placement({ go_url: null })], { target_url: null })], [group()])
    expect(copyText(row)).toBe('Come dance!')
  })
})

describe('daysSince', () => {
  it('counts whole days and never goes negative', () => {
    const now = new Date('2026-12-23T12:00:00Z')
    expect(daysSince('2026-12-21T13:00:00Z', now)).toBe(1)
    expect(daysSince('2026-12-24T12:00:00Z', now)).toBe(0)
    expect(daysSince(null, now)).toBeNull()
  })
})

describe('groupScore', () => {
  it('ranks a group that brought a lead above one that only got clicks', () => {
    expect(groupScore(group({ leads: 1 }))).toBeGreaterThan(groupScore(group({ clicks: 30 })))
  })

  it('ranks a group that keeps rejecting posts below one never posted in', () => {
    expect(groupScore(group({ rejected: 4 }))).toBeLessThan(groupScore(group()))
  })
})

describe('announcementTotals', () => {
  it('counts a repeat posting once as a group and again as a post', () => {
    const totals = announcementTotals(announcement([
      placement({ id: 1, status: 'rejected', clicks: 0 }),
      placement({ id: 2, status: 'live', clicks: 7 }),
      placement({ id: 3, group_id: 2, status: 'planned' }),
    ]))
    expect(totals).toEqual({ groups: 2, posted: 2, clicks: 7 })
  })
})

describe('isWebUrl', () => {
  it.each(['https://band.test/shows/krakow', ' http://example.com '])('takes %s', (text) => {
    expect(isWebUrl(text)).toBe(true)
  })

  it.each(['', 'krakow show', 'https://', 'https://localhost', 'ftp://example.com/a', 'javascript:alert(1)'])('refuses %s', (text) => {
    expect(isWebUrl(text)).toBe(false)
  })
})

describe('fillFromPreview', () => {
  const preview = { title: ' Ska Night ', description: '14 Feb, doors 19:00.' }

  it('fills an empty form from the page', () => {
    expect(fillFromPreview({ title: '', body: '' }, preview))
      .toEqual({ title: 'Ska Night', body: '14 Feb, doors 19:00.', filled: ['title', 'body'] })
  })

  it('leaves alone what was already typed', () => {
    expect(fillFromPreview({ title: 'My name', body: '  ' }, preview))
      .toEqual({ title: 'My name', body: '14 Feb, doors 19:00.', filled: ['body'] })
    expect(fillFromPreview({ title: 'My name', body: 'My text' }, preview).filled).toEqual([])
  })

  it('fills nothing from a page that said nothing', () => {
    expect(fillFromPreview({ title: '', body: '' }, { title: null, description: '  ' }))
      .toEqual({ title: '', body: '', filled: [] })
  })
})

describe('groups by country', () => {
  const pl = group({ id: 1, countries: ['PL'] })
  const both = group({ id: 2, countries: ['PL', 'DE'] })
  const world = group({ id: 3, countries: [INTERNATIONAL] })
  const untagged = group({ id: 4 })
  const all = [pl, both, world, untagged]

  it('collects each country once', () => {
    expect([...usedCountries(all)]).toEqual(['PL', 'DE', INTERNATIONAL])
  })

  it('keeps the groups tagged with it, and only those', () => {
    expect(groupsInCountry(all, 'PL')).toEqual([pl, both])
    expect(groupsInCountry(all, INTERNATIONAL)).toEqual([world])
  })

  it('hides nothing without a filter, or for a country no group has any more', () => {
    expect(groupsInCountry(all, '')).toEqual(all)
    expect(groupsInCountry(all, 'FR')).toEqual(all)
  })
})

describe('a version per group', () => {
  const row = (p: Partial<PromotionPlacement> = {}, a: Partial<PromotionAnnouncement> = {}) =>
    placementRows([announcement([placement(p)], a)], [group()])[0]

  it('copies the group\'s own wording in place of the announcement\'s', () => {
    expect(copyText(row({ body: ' Own words ' }))).toBe('Own words\n\nhttps://band.test/go/abc12345')
    expect(copyText(row())).toBe('Come dance!\n\nhttps://band.test/go/abc12345')
  })

  it('asks for a version only for a planned post with a text and none of its own', () => {
    expect(needsVersion(row(), true)).toBe(true)
    expect(needsVersion(row(), false)).toBe(false)
    expect(needsVersion(row({ body: 'Own words' }), true)).toBe(false)
    expect(needsVersion(row({ status: 'live' }), true)).toBe(false)
    expect(needsVersion(row({}, { body: '  ' }), true)).toBe(false)
  })
})

describe('clearedByEdit', () => {
  const written = placement({ id: 1, body: 'Own words' })
  const blank = placement({ id: 2 })
  const posted = placement({ id: 3, status: 'live', body: 'What went out' })
  const saved = announcement([written, blank, posted], { body: 'Doors 19:00.' })

  it('names the planned posts with a text of their own once the text or the rules change', () => {
    expect(clearedByEdit(saved, { body: 'Doors 20:00.', ai_rules: null })).toEqual([written])
    expect(clearedByEdit(saved, { body: 'Doors 19:00.', ai_rules: 'No emoji.' })).toEqual([written])
    expect(clearedByEdit(saved, { body: null, ai_rules: null })).toEqual([written])
  })

  it('names none when both are as they were', () => {
    expect(clearedByEdit(saved, { body: 'Doors 19:00.', ai_rules: null })).toEqual([])
  })
})

describe('group views', () => {
  const posted = group({ id: 1, posts: 3 })
  const fresh = group({ id: 2 })
  const waiting = group({ id: 3, membership: 'requested', join_requested_at: '2026-12-10T10:00:00Z' })
  const waitingLonger = group({ id: 4, membership: 'requested', join_requested_at: '2026-12-01T10:00:00Z' })
  const gaveUp = group({ id: 5, membership: 'requested', archived: true })
  const all = [posted, fresh, waiting, waitingLonger, gaveUp]

  it('narrows to the groups never posted in, or still waiting to be let in', () => {
    expect(groupsInView(all, 'all')).toEqual(all)
    expect(groupsInView(all, 'unposted')).toEqual([fresh, waiting, waitingLonger, gaveUp])
    expect(groupsInView(all, 'joining')).toEqual([waiting, waitingLonger, gaveUp])
  })

  it('lists what is waiting on a group\'s admins, longest wait first, archived ones left out', () => {
    expect(joiningGroups(all)).toEqual([waitingLonger, waiting])
  })
})
