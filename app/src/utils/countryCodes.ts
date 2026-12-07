/**
 * A country's name in the admin's language, or null when the code names no
 * region — `fallback: 'none'` makes Intl answer undefined instead of echoing
 * the code back, which is what lets this double as validation.
 */
export function countryName(code: string, locale: string): string | null {
  try {
    const names = new Intl.DisplayNames([locale], { type: 'region', fallback: 'none' })
    return names.of(code) ?? null
  } catch {
    return null
  }
}

/**
 * What the band typed, as a code to add to the list: upper-cased, one Stripe
 * ships to (`supported`, from the API) and not already there. Null means
 * "nothing to add". Intl alone is not enough: it names IR, CU or EU, and one
 * code Stripe refuses would stop every merch checkout.
 */
export function parseCountryCode(input: string, existing: readonly string[], supported: readonly string[]): string | null {
  const code = input.trim().toUpperCase()
  if (existing.includes(code) || !supported.includes(code)) return null
  return code
}
