export type PlacementStatus = 'planned' | 'pending' | 'live' | 'rejected'
export type PlacementVerdict = 'nothing' | 'some' | 'conversation' | 'lead'

/** A place the band posts in, with its scorecard. */
export interface PromotionGroup {
  id: number
  name: string
  url: string
  is_moderated: boolean
  notes: string | null
  archived: boolean
  /** Postings actually made (planned ones do not count; a repeat counts again). */
  posts: number
  /** Never approved, or removed afterwards. */
  rejected: number
  some: number
  conversations: number
  leads: number
  clicks: number
  last_posted_at: string | null
}

export interface PromotionGroupPayload {
  name?: string
  url?: string
  is_moderated?: boolean
  notes?: string | null
  archived?: boolean
}

/** One posting of one announcement in one group. */
export interface PromotionPlacement {
  id: number
  announcement_id: number
  group_id: number
  status: PlacementStatus
  post_url: string | null
  /** The counted link; null when the announcement points nowhere. */
  go_url: string | null
  posted_at: string | null
  live_at: string | null
  checked_at: string | null
  verdict: PlacementVerdict | null
  note: string | null
  clicks: number
  /** Live for a week with no verdict — decided by the API. */
  due: boolean
}

export interface PromotionPlacementPayload {
  status?: PlacementStatus
  post_url?: string | null
  verdict?: PlacementVerdict | null
  note?: string | null
}

export interface PromotionAnnouncement {
  id: number
  title: string
  body: string | null
  target_url: string | null
  archived: boolean
  created_at: string | null
  placements: PromotionPlacement[]
}

export interface PromotionAnnouncementPayload {
  title?: string
  body?: string | null
  target_url?: string | null
  archived?: boolean
  group_ids?: number[]
}

export interface PromotionSummary {
  pending: number
  due: number
}
