import type { RenderableClip } from './clip'
import type { BandMember } from './bandMember'
import type { SocialLink } from './socialLink'
import type { ReleaseType, ReleasePlatform } from './release'

export interface BandProfile {
  id: number
  name: string
  bio_short: string | null
  bio_medium: string | null
  bio_long: string | null
  bio_full: string | null
  about_bio_variant: 'short' | 'medium' | 'long' | 'full'
  formation_year: number | null
  hometown: string | null
  genres: string | null
  comparable_artists: string | null
  booking_email: string | null
  press_email: string | null
  contact_email: string | null
  artistic_statement: string | null
  stat_spotify_monthly: number | null
  stat_instagram_followers: number | null
  stat_tiktok_followers: number | null
  stat_youtube_subscribers: number | null
  stat_facebook_followers: number | null
  logo_url: string | null
  website_logo_id: number | null
  /** What the header shows: the logo, the name or both — see lib/headerLogo.ts. */
  show_header_logo: boolean
  show_header_name: boolean
  /** Every logo but the deprecated ones. */
  logos?: { id: number; url: string; width: number | null; height: number | null }[]
  tech_rider_url: string | null
  career_level: 1 | 2 | 3 | 4
  members?: BandMember[]
  social_links?: SocialLink[]
  updated_at: string
  translations?: {
    bio_short:          { en?: string | null; pl?: string | null }
    bio_medium:         { en?: string | null; pl?: string | null }
    bio_long:           { en?: string | null; pl?: string | null }
    bio_full:           { en?: string | null; pl?: string | null }
    artistic_statement: { en?: string | null; pl?: string | null }
  }
}

// EPK data from GET /api/band-profile/epk

export interface EpkSocialLink { platform: string; url: string; label: string | null }
export interface EpkTrackLink  { platform: ReleasePlatform; url: string }
export interface EpkTrack      { id: number; title: string; duration: string | null; sort_order: number; links: EpkTrackLink[] }
export interface EpkReleaseLink{ platform: ReleasePlatform; url: string }

export interface EpkRelease {
  id: number
  title: string
  type: ReleaseType
  release_date: string | null
  cover_image: string | null
  description: string | null
  links: EpkReleaseLink[]
  tracks: EpkTrack[]
}

export interface EpkPhoto   { id: number; image_url: string | null; caption: string | null }

export interface EpkPressArticle {
  id: number
  url: string
  og_title: string | null
  og_description: string | null
  og_image: string | null
  og_site_name: string | null
  published_at: string | null
  tags: { id: number; name: string }[]
}

export interface EpkConcert {
  id: number
  date: string
  start_time: string | null
  venue: { name: string; city: string | null; country: string | null } | null
  links: { label: string; url: string }[]
}

export interface EpkTestimonial {
  id: number
  name: string
  role: string | null
  company: string | null
  quote: string
}

/** A clip frozen in the snapshot — what ClipsGrid renders, title already resolved. */
export type EpkClip = RenderableClip

export interface EpkData {
  name: string
  bio_short: string | null
  bio_medium: string | null
  bio_long: string | null
  formation_year: number | null
  hometown: string | null
  genres: string | null
  comparable_artists: string | null
  booking_email: string | null
  press_email: string | null
  stat_spotify_monthly: number | null
  stat_instagram_followers: number | null
  stat_tiktok_followers: number | null
  stat_youtube_subscribers: number | null
  stat_facebook_followers: number | null
  logo_url: string | null
  social_links: EpkSocialLink[]
  // Optional: EpkSnapshotBuilder does not emit testimonials, and published EPK
  // versions store a frozen snapshot — so older snapshots will never carry the
  // field even if the builder starts sending it. Consumers must guard.
  testimonials?: EpkTestimonial[]
  // Optional for the same reason as testimonials: snapshots published before
  // the builder emitted clips never carry the key. Read as `epk.clips ?? []`.
  clips?: EpkClip[]
  featured_release: EpkRelease | null
  press_photos: EpkPhoto[]
  press_articles: EpkPressArticle[]
  upcoming_concerts: EpkConcert[]
}
