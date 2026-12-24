import type {
  PlacementStatus, PlacementVerdict, PromotionAnnouncement, PromotionAnnouncementPayload, PromotionGroup, PromotionLinkPreview, PromotionPlacement,
} from '@/types/promotion'

/**
 * The Promotion logbook's pure logic. A util, not a composable: vitest runs
 * in `node`, and useAuth reads localStorage at import (app/CLAUDE.md).
 */

export const PLACEMENT_STATUSES: readonly PlacementStatus[] = ['planned', 'pending', 'live', 'rejected']
export const PLACEMENT_VERDICTS: readonly PlacementVerdict[] = ['nothing', 'some', 'conversation', 'lead']

/** A placement with the two records it joins, ready for a row. */
export interface PlacementRow {
  placement: PromotionPlacement
  announcement: PromotionAnnouncement
  /** Undefined only while the groups list is still loading. */
  group: PromotionGroup | undefined
}

export function placementRows(announcements: readonly PromotionAnnouncement[], groups: readonly PromotionGroup[]): PlacementRow[] {
  const byId = new Map(groups.map(g => [g.id, g]))
  return announcements.flatMap(announcement =>
    announcement.placements.map(placement => ({ placement, announcement, group: byId.get(placement.group_id) })))
}

const oldestFirst = (key: 'posted_at' | 'live_at') => (a: PlacementRow, b: PlacementRow): number =>
  (a.placement[key] ?? '').localeCompare(b.placement[key] ?? '')

/** What is waiting on the admin: approvals to chase, then live posts to judge. */
export function toCheck(rows: readonly PlacementRow[]): { pending: PlacementRow[]; due: PlacementRow[] } {
  return {
    pending: rows.filter(r => r.placement.status === 'pending').sort(oldestFirst('posted_at')),
    due: rows.filter(r => r.placement.due).sort(oldestFirst('live_at')),
  }
}

/**
 * Where "open" goes: the post itself once its link is known, the group until
 * then — a post waiting for approval has no link of its own.
 */
export function openUrl(row: PlacementRow): string | null {
  return row.placement.post_url ?? row.group?.url ?? null
}

/** What goes on the clipboard: this group's wording (or the announcement's), then its counted link. */
export function copyText(row: PlacementRow): string {
  return [(row.placement.body ?? row.announcement.body)?.trim(), row.placement.go_url].filter(Boolean).join('\n\n')
}

/** Whole days between an ISO instant and now; null when there is no instant. */
export function daysSince(iso: string | null, now: Date = new Date()): number | null {
  if (!iso) return null
  const then = new Date(iso).getTime()
  return Number.isNaN(then) ? null : Math.max(0, Math.floor((now.getTime() - then) / 86_400_000))
}

/**
 * One number for "is this group worth posting in again?" — what the Groups
 * table sorts by. The weights are a judgement, not a measurement: a lead is
 * what the band is there for, a conversation is reach, a post that never
 * appeared cost the effort and returned nothing.
 */
export const SCORE_WEIGHTS = { lead: 10, conversation: 4, some: 1, click: 0.2, rejected: -2 } as const

export function groupScore(group: Pick<PromotionGroup, 'leads' | 'conversations' | 'some' | 'clicks' | 'rejected'>): number {
  const raw = group.leads * SCORE_WEIGHTS.lead
    + group.conversations * SCORE_WEIGHTS.conversation
    + group.some * SCORE_WEIGHTS.some
    + group.clicks * SCORE_WEIGHTS.click
    + group.rejected * SCORE_WEIGHTS.rejected
  return Math.round(raw * 10) / 10
}

/** Announcement totals for its list row. */
export function announcementTotals(announcement: PromotionAnnouncement): { groups: number; posted: number; clicks: number } {
  return {
    groups: new Set(announcement.placements.map(p => p.group_id)).size,
    posted: announcement.placements.filter(p => p.status !== 'planned').length,
    clicks: announcement.placements.reduce((sum, p) => sum + p.clicks, 0),
  }
}

/** Something worth asking the API about: a complete http(s) address. */
export function isWebUrl(text: string): boolean {
  try {
    const url = new URL(text.trim())
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.hostname.includes('.')
  } catch {
    return false
  }
}

export type PreviewField = 'title' | 'body'

/**
 * What a link's preview does to the announcement form: the page's title
 * becomes the name, its description the post text. Blanks only — what the
 * admin typed wins over the page, as it does for a clip's Retrieve.
 * `filled` names what changed, so the form can say what happened.
 */
export function fillFromPreview(
  form: { title: string; body: string },
  preview: PromotionLinkPreview,
): { title: string; body: string; filled: PreviewField[] } {
  const filled: PreviewField[] = []
  const pick = (field: PreviewField, offered: string | null): string => {
    const value = offered?.trim()
    if (!value || form[field].trim()) return form[field]
    filled.push(field)
    return value
  }
  return { title: pick('title', preview.title), body: pick('body', preview.description), filled }
}

/** The tag for a group about no one country. Mirrors PromotionGroup::INTERNATIONAL in the API. */
export const INTERNATIONAL = 'INT' // i18n-ignore: a stored tag, not copy — its name comes from the catalogue

export function usedCountries(groups: readonly Pick<PromotionGroup, 'countries'>[]): Set<string> {
  return new Set(groups.flatMap(g => g.countries))
}

/**
 * The groups tagged with `code`; every group for '' or for a code none of
 * them has, so a filter whose last group was retagged cannot hide the list.
 */
export function groupsInCountry<T extends Pick<PromotionGroup, 'countries'>>(groups: readonly T[], code: string): T[] {
  const matching = groups.filter(g => g.countries.includes(code))
  return matching.length ? matching : [...groups]
}

/**
 * Whether "Copy post" should first have this group's own wording written:
 * the assistant is available, there is a text to reword, and this planned
 * post has none of its own yet. A version already there is never replaced
 * by a copy — that would spend tokens and throw away an edit.
 */
export function needsVersion(row: PlacementRow, canWrite: boolean): boolean {
  return canWrite && row.placement.status === 'planned' && !row.placement.body && !!row.announcement.body?.trim()
}

/**
 * The planned posts whose own text the API drops when `next` is saved: their
 * version was written from the post text and the rules as they were. Mirrors
 * PromotionAnnouncementController::update — a changed name or link drops none.
 */
export function clearedByEdit(
  announcement: PromotionAnnouncement,
  next: Pick<PromotionAnnouncementPayload, 'body' | 'ai_rules'>,
): PromotionPlacement[] {
  const same = (next.body ?? null) === (announcement.body ?? null) && (next.ai_rules ?? null) === (announcement.ai_rules ?? null)
  return same ? [] : announcement.placements.filter(p => p.status === 'planned' && p.body)
}

export const GROUP_VIEWS = ['all', 'unposted', 'joining'] as const
export type GroupView = typeof GROUP_VIEWS[number]

/** The Groups table's view: everything, never posted in, or still waiting to be let in. */
export function groupsInView<T extends Pick<PromotionGroup, 'posts' | 'membership'>>(groups: readonly T[], view: GroupView): T[] {
  if (view === 'unposted') return groups.filter(g => g.posts === 0)
  if (view === 'joining') return groups.filter(g => g.membership === 'requested')
  return [...groups]
}

/** Groups the band asked to join and is not in yet, longest wait first. */
export function joiningGroups<T extends Pick<PromotionGroup, 'membership' | 'archived' | 'join_requested_at'>>(groups: readonly T[]): T[] {
  return groups
    .filter(g => g.membership === 'requested' && !g.archived)
    .sort((a, b) => (a.join_requested_at ?? '').localeCompare(b.join_requested_at ?? ''))
}
