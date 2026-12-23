import type {
  PlacementStatus, PlacementVerdict, PromotionAnnouncement, PromotionGroup, PromotionPlacement,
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

/** What goes on the clipboard: the text, then this group's counted link. */
export function copyText(row: PlacementRow): string {
  return [row.announcement.body?.trim(), row.placement.go_url].filter(Boolean).join('\n\n')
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
