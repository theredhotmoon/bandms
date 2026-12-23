import { describe, expect, it } from 'vitest'
import type { PromotionAnnouncement, PromotionGroup, PromotionPlacement } from '@/types/promotion'
import { announcementTotals, copyText, daysSince, groupScore, openUrl, placementRows, toCheck } from './promotion'

const group = (over: Partial<PromotionGroup> = {}): PromotionGroup => ({
  id: 1, name: 'Ska Fans PL', url: 'https://facebook.com/groups/skafans', is_moderated: false, notes: null, archived: false,
  posts: 0, rejected: 0, some: 0, conversations: 0, leads: 0, clicks: 0, last_posted_at: null, ...over,
})

const placement = (over: Partial<PromotionPlacement> = {}): PromotionPlacement => ({
  id: 1, announcement_id: 1, group_id: 1, status: 'planned', post_url: null, go_url: 'https://band.test/go/abc12345',
  posted_at: null, live_at: null, checked_at: null, verdict: null, note: null, clicks: 0, due: false, ...over,
})

const announcement = (placements: PromotionPlacement[], over: Partial<PromotionAnnouncement> = {}): PromotionAnnouncement => ({
  id: 1, title: 'Gig 14 Feb', body: 'Come dance!', target_url: 'https://band.test/shows/krakow', archived: false,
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
