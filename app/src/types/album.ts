import type { Lang } from '@/locales'
import type { Localized } from './website-module'
import type { Tag } from './tag'

export interface AlbumVenue {
  id: number
  name: string
}

export interface AlbumConcert {
  id: number
  date: string
  description: string | null
}

export interface AlbumPhoto {
  id: number
  image_url: string | null
  sort_order: number
  caption: string | null
  epk_featured: boolean
  /** Band members in this photo — any number. Null when the response did not load them. */
  member_ids?: number[] | null
}

export interface Album {
  id: number
  /** Resolved for the request's language, down the fallback chain. */
  title: string
  /** The default locale's slug — the album's stable key. */
  slug: string
  /** Every locale, as stored — a blank one is null. */
  translations: { title: Record<Lang, string | null>; slug: Localized }
  description: string | null
  taken_at: string | null
  published_at: string | null
  /** Off: left out of the public Gallery; its page and cards elsewhere stay. */
  show_in_gallery: boolean
  /** The Gallery's order, lowest first — set by dragging the admin list. */
  sort_order: number
  venue: AlbumVenue | null
  concert: AlbumConcert | null
  tags: Tag[]
  photos: AlbumPhoto[]
  photo_count: number
  cover_url: string | null
  created_at: string
  updated_at: string
}

/** Every locale, a blank one as null (compactBag); `{}` when all are blank. */
export type AlbumTitleBag = Partial<Record<Lang, string | null>>

export interface AlbumPayload {
  title: AlbumTitleBag
  /** A null locale is generated (default) or cleared (others) by the API. */
  slug?: Partial<Localized>
  description?: string | null
  venue_id?: number | null
  concert_id?: number | null
  taken_at?: string | null
  published_at?: string | null
  show_in_gallery?: boolean
  tag_ids?: number[]
}

export interface BatchAlbumUploadMeta {
  title: AlbumTitleBag
  /** A null locale is generated (default) or cleared (others) by the API. */
  slug?: Partial<Localized>
  description?: string | null
  venue_id?: number | null
  concert_id?: number | null
  taken_at?: string | null
  published_at?: string | null
  show_in_gallery?: boolean
  tag_ids?: number[]
}
