import type { BandProfile } from '@/types/bandProfile'

export interface HeaderLogo {
  url: string
  /** Pixel size, for the <img> to reserve its space. Null for an SVG. */
  width: number | null
  height: number | null
}

type LogoFields = Pick<BandProfile, 'show_header_logo' | 'website_logo_id' | 'logo_url' | 'logos'>

/**
 * The logo the header shows, or null for none.
 *
 * The "Website logo" pin wins, then the default logo. `logos` carries no
 * deprecated ones, so a pin on a logo since deprecated falls through to the
 * default. Switched on with nothing uploaded is null too: the header is the
 * home link, and it must never be empty.
 */
export function headerLogo(profile: LogoFields | null): HeaderLogo | null {
  if (profile?.show_header_logo !== true) return null

  const logos = profile.logos ?? []
  const logo = logos.find(l => l.id === profile.website_logo_id)
    ?? logos.find(l => l.url === profile.logo_url)
  if (logo) return { url: logo.url, width: logo.width, height: logo.height }

  return profile.logo_url ? { url: profile.logo_url, width: null, height: null } : null
}

/**
 * Whether the band's name stands in the header. Without a logo it always does,
 * whatever the switch says: the home link must have something in it. Missing
 * reads as on, like the column's default.
 */
export function showsHeaderName(profile: Pick<BandProfile, 'show_header_name'> | null, logo: HeaderLogo | null): boolean {
  return logo === null || profile?.show_header_name !== false
}
