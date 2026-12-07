import { describe, expect, it } from 'vitest'
import { countryName, parseCountryCode } from './countryCodes'

describe('countryName', () => {
  it('names a region in the given language', () => {
    expect(countryName('DE', 'en')).toBe('Germany')
    expect(countryName('DE', 'pl')).toBe('Niemcy')
  })

  it('answers null for a code that is no region', () => {
    expect(countryName('QQ', 'en')).toBeNull()
    expect(countryName('nope', 'en')).toBeNull()
  })
})

describe('parseCountryCode', () => {
  const SUPPORTED = ['PL', 'DE', 'US', 'XK']

  it('upper-cases and trims what was typed', () => {
    expect(parseCountryCode(' pl ', [], SUPPORTED)).toBe('PL')
  })

  it('refuses a code already in the list', () => {
    expect(parseCountryCode('pl', ['PL'], SUPPORTED)).toBeNull()
  })

  it('refuses a code Stripe does not ship to, even one Intl can name', () => {
    expect(countryName('IR', 'en')).not.toBeNull()
    for (const bad of ['', 'P', 'POL', 'P1', 'QQ', 'IR', 'EU']) expect(parseCountryCode(bad, [], SUPPORTED)).toBeNull()
  })
})
