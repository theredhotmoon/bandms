export type PlacementStatus = 'planned' | 'pending' | 'live' | 'rejected'
export type GroupMembership = 'member' | 'requested'
export type PlacementVerdict = 'nothing' | 'some' | 'conversation' | 'lead'

/** A place the band posts in, with its scorecard. */
export interface PromotionGroup {
  id: number
  name: string
  url: string
  /** Country codes, and/or INTERNATIONAL (utils/promotion). Empty when untagged. */
  countries: string[]
  /** `requested`: the band asked to join and is still waiting. */
  membership: GroupMembership
  join_requested_at: string | null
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
  countries?: string[]
  membership?: GroupMembership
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
  /** This group's own wording; null when the announcement's text is posted as written. */
  body: string | null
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
  body?: string | null
  post_url?: string | null
  verdict?: PlacementVerdict | null
  note?: string | null
}

export interface PromotionAnnouncement {
  id: number
  title: string
  body: string | null
  /** The band's standing instructions for the per-group rewrite. */
  ai_rules: string | null
  target_url: string | null
  archived: boolean
  created_at: string | null
  placements: PromotionPlacement[]
}

export interface PromotionAnnouncementPayload {
  title?: string
  body?: string | null
  ai_rules?: string | null
  target_url?: string | null
  archived?: boolean
  group_ids?: number[]
}

export interface PromotionSummary {
  pending: number
  joining: number
  due: number
}

/** What the linked page calls itself. Null where the page did not say. */
export interface PromotionLinkPreview {
  title: string | null
  description: string | null
}
