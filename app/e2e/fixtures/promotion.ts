import { expect, type APIRequestContext } from '@playwright/test'
import { adminHeaders } from './admin-api'

const BASE = '/api/admin/promotion'

interface Placement { id: number; status: string; clicks: number; go_url: string | null }
interface Announcement { id: number; title: string; ai_rules: string | null; placements: Placement[] }
interface Group { id: number; name: string; posts: number; leads: number; clicks: number }

export async function promotionAnnouncements(request: APIRequestContext): Promise<Announcement[]> {
  const res = await request.get(`${BASE}/announcements`, { headers: adminHeaders() })
  expect(res.ok(), `GET announcements → ${res.status()}`).toBe(true)
  return (await res.json()).data
}

export async function promotionGroups(request: APIRequestContext): Promise<Group[]> {
  const res = await request.get(`${BASE}/groups`, { headers: adminHeaders() })
  expect(res.ok(), `GET groups → ${res.status()}`).toBe(true)
  return (await res.json()).data
}

export async function createPromotionGroup(request: APIRequestContext, name: string, moderated = false, countries: string[] = [],
  membership: 'member' | 'requested' = 'member',
): Promise<Group> {
  const res = await request.post(`${BASE}/groups`, {
    headers: adminHeaders(),
    // A group can be registered only once, by its link: one link per name.
    data: { name, url: `https://www.facebook.com/groups/${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, is_moderated: moderated, countries, membership },
  })
  expect(res.ok(), `POST group → ${res.status()}`).toBe(true)
  return (await res.json()).data
}

export async function createPromotionAnnouncement(
  request: APIRequestContext, title: string, targetUrl: string, groupIds: number[],
): Promise<Announcement> {
  const res = await request.post(`${BASE}/announcements`, {
    headers: adminHeaders(),
    data: { title, body: 'E2E post text', target_url: targetUrl, group_ids: groupIds },
  })
  expect(res.ok(), `POST announcement → ${res.status()}`).toBe(true)
  return (await res.json()).data
}

export async function markPromotionPosted(request: APIRequestContext, placementId: number): Promise<void> {
  const res = await request.post(`${BASE}/placements/${placementId}/posted`, { headers: adminHeaders() })
  expect(res.ok(), `POST posted → ${res.status()}`).toBe(true)
}

/**
 * Remove everything a spec made, found by the stamp in its names.
 *
 * The API refuses to delete an announcement once it was posted, and a group
 * once anything was logged against it — that is the feature. So the sweep
 * first walks each placement back to `planned` (the mis-click correction),
 * which makes the announcement deletable, and the group after it.
 */
export async function sweepPromotion(request: APIRequestContext, stamp: string): Promise<void> {
  const failed: string[] = []
  const ok = (what: string, status: number) => { if (status >= 400) failed.push(`${what} → ${status}`) }

  for (const announcement of (await promotionAnnouncements(request)).filter(a => a.title.includes(stamp))) {
    for (const placement of announcement.placements) {
      if (placement.status === 'planned') continue
      const back = await request.put(`${BASE}/placements/${placement.id}`, { headers: adminHeaders(), data: { status: 'planned' } })
      ok(`PUT placement ${placement.id}`, back.status())
    }
    ok(`DELETE announcement ${announcement.id}`,
      (await request.delete(`${BASE}/announcements/${announcement.id}`, { headers: adminHeaders() })).status())
  }
  for (const group of (await promotionGroups(request)).filter(g => g.name.includes(stamp))) {
    ok(`DELETE group ${group.id}`, (await request.delete(`${BASE}/groups/${group.id}`, { headers: adminHeaders() })).status())
  }

  expect(failed, 'promotion cleanup failed').toEqual([])
}
