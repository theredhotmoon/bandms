import type {
  PromotionAnnouncement, PromotionAnnouncementPayload, PromotionGroup, PromotionGroupPayload,
  PromotionLinkPreview, PromotionPlacement, PromotionPlacementPayload, PromotionSummary,
} from '@/types/promotion'
import { API_BASE, assertSafeId, authHeaders, handleResponse } from './client'

const BASE = `${API_BASE}/api/admin/promotion`

interface Wrapped<T> { data: T }

async function call<T>(token: string, path: string, method = 'GET', body?: unknown): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: authHeaders(token),
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  return handleResponse<Wrapped<T>>(res).then(r => r?.data)
}

export function fetchPromotionSummary(token: string): Promise<PromotionSummary> {
  return call(token, '/summary')
}

export function fetchPromotionGroups(token: string): Promise<PromotionGroup[]> {
  return call(token, '/groups')
}

export function createPromotionGroup(token: string, payload: PromotionGroupPayload): Promise<PromotionGroup> {
  return call(token, '/groups', 'POST', payload)
}

export function updatePromotionGroup(token: string, id: number, payload: PromotionGroupPayload): Promise<PromotionGroup> {
  assertSafeId(id)
  return call(token, `/groups/${id}`, 'PUT', payload)
}

export function deletePromotionGroup(token: string, id: number): Promise<void> {
  assertSafeId(id)
  return call(token, `/groups/${id}`, 'DELETE')
}

export function fetchPromotionAnnouncements(token: string): Promise<PromotionAnnouncement[]> {
  return call(token, '/announcements')
}

export function createPromotionAnnouncement(token: string, payload: PromotionAnnouncementPayload): Promise<PromotionAnnouncement> {
  return call(token, '/announcements', 'POST', payload)
}

export function updatePromotionAnnouncement(token: string, id: number, payload: PromotionAnnouncementPayload): Promise<PromotionAnnouncement> {
  assertSafeId(id)
  return call(token, `/announcements/${id}`, 'PUT', payload)
}

export function deletePromotionAnnouncement(token: string, id: number): Promise<void> {
  assertSafeId(id)
  return call(token, `/announcements/${id}`, 'DELETE')
}

/** Tick more groups for an existing announcement. */
export function placePromotionAnnouncement(token: string, id: number, groupIds: number[]): Promise<PromotionAnnouncement> {
  assertSafeId(id)
  return call(token, `/announcements/${id}/placements`, 'POST', { group_ids: groupIds })
}

export function updatePromotionPlacement(token: string, id: number, payload: PromotionPlacementPayload): Promise<PromotionPlacement> {
  assertSafeId(id)
  return call(token, `/placements/${id}`, 'PUT', payload)
}

export function markPromotionPlacementPosted(token: string, id: number): Promise<PromotionPlacement> {
  assertSafeId(id)
  return call(token, `/placements/${id}/posted`, 'POST')
}

export function repostPromotionPlacement(token: string, id: number): Promise<PromotionPlacement> {
  assertSafeId(id)
  return call(token, `/placements/${id}/repost`, 'POST')
}

export function deletePromotionPlacement(token: string, id: number): Promise<void> {
  assertSafeId(id)
  return call(token, `/placements/${id}`, 'DELETE')
}

/** The title and description of the page a link points to. Writes nothing. */
export function fetchPromotionLinkPreview(token: string, url: string): Promise<PromotionLinkPreview> {
  return call(token, '/link-preview', 'POST', { url })
}

/** Have the text model write this group's own wording. Answers the placement, with it in `body`. */
export function writePromotionVariant(token: string, id: number): Promise<PromotionPlacement> {
  assertSafeId(id)
  return call(token, `/placements/${id}/variant`, 'POST')
}
