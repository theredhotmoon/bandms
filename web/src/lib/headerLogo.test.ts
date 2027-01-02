import { describe, expect, it } from 'vitest'
import { headerLogo, showsHeaderName } from './headerLogo'

const main = { id: 1, url: '/storage/logos/main.png', width: 800, height: 200 }
const light = { id: 2, url: '/storage/logos/light.svg', width: null, height: null }
const profile = { show_header_logo: true, website_logo_id: null, logo_url: main.url, logos: [main, light] }

describe('headerLogo', () => {
  it('is null while the switch is off, whatever is uploaded or pinned', () => {
    expect(headerLogo({ ...profile, show_header_logo: false, website_logo_id: 2 })).toBeNull()
  })

  it('is null when the profile could not be read', () => {
    expect(headerLogo(null)).toBeNull()
  })

  it('uses the default logo when none is pinned', () => {
    expect(headerLogo(profile)).toEqual({ url: main.url, width: 800, height: 200 })
  })

  it('prefers the logo pinned for the website', () => {
    expect(headerLogo({ ...profile, website_logo_id: 2 })?.url).toBe(light.url)
  })

  it('falls back to the default when the pinned logo is no longer listed', () => {
    expect(headerLogo({ ...profile, website_logo_id: 99 })?.url).toBe(main.url)
  })

  it('is null when switched on with no logo, so the header keeps the name', () => {
    expect(headerLogo({ ...profile, logo_url: null, logos: [] })).toBeNull()
  })
})

describe('showsHeaderName', () => {
  const logo = { url: main.url, width: 800, height: 200 }

  it('follows the switch beside a logo', () => {
    expect(showsHeaderName({ show_header_name: true }, logo)).toBe(true)
    expect(showsHeaderName({ show_header_name: false }, logo)).toBe(false)
  })

  it('is always on without a logo, so the home link is never empty', () => {
    expect(showsHeaderName({ show_header_name: false }, null)).toBe(true)
    expect(showsHeaderName(null, null)).toBe(true)
  })
})
