import type { CopyField, CopyKeys, CountedKeys, ResolvedCopy } from './types'

/**
 * Identity helper that keeps the field list's literal `key` types, so
 * `resolveCopy()` returns an object whose properties TypeScript can check.
 * Without it a `CopyField[]` annotation widens every key to `string` and a
 * typo in `t.upcomingTitle` becomes an undefined rendered on the page.
 */
export function defineCopy<const F extends readonly CopyField[]>(fields: F): F {
  return fields
}

function filled(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== ''
}

/**
 * Merge the band's overrides over the registry defaults for one locale.
 *
 * `settings` is `module_config.<slug>.settings` from `GET /api/site-config`:
 * this locale's overrides only. A key the band never touched is absent; a
 * key they cleared in one locale is absent for that locale — both mean
 * "print the default". Whitespace-only counts as empty, so a stray space in
 * the admin cannot blank a heading.
 *
 * `fallback` is `module_config.<slug>.settings_fallback` — the same bag with
 * the server's locale chain applied (a Polish-only value shows up under
 * `en`). It is consulted for one case only: a field whose registry default
 * for this locale is *empty*. "Print the default" would mean "print
 * nothing" there, and a band that wrote the Contact kicker in one language
 * has always seen it on both. For every other field the other language's
 * override is deliberately ignored — the registry default wins, exactly as
 * the admin's placeholder promises.
 *
 * A locale with no default of its own reads `en`. That is the one deliberate
 * registry-level fallback.
 */
export function resolveCopy<F extends readonly CopyField[]>(
  fields: F,
  lang: string,
  settings?: Readonly<Record<string, unknown>> | null,
  fallback?: Readonly<Record<string, unknown>> | null,
): ResolvedCopy<F> {
  const out: Record<string, string> = {}

  for (const field of fields) {
    const own = settings?.[field.key]
    const dflt = field.defaults[lang] ?? field.defaults.en
    const chained = fallback?.[field.key]
    out[field.key] = filled(own) ? own : dflt === '' && filled(chained) ? chained : dflt
  }

  return out as Record<CopyKeys<F>, string>
}

/**
 * Wording that depends on how many items it stands over or counts: a heading
 * ("Videos" → "Video" over one) or a unit ("12 photos" → "1 photo").
 *
 * The form is the locale's own plural category for `count`, so Polish gets
 * its three: `<key>One` for 1 ("1 zdjęcie"), `<key>Few` for counts ending in
 * 2–4 ("2 zdjęcia", "23 zdjęcia"), and the field itself for the rest
 * ("5 zdjęć", "12 zdjęć"). English only ever picks One or the field. A field
 * with no sibling for the category prints as it is — headings have no Few.
 *
 * The band's own wording always wins. If they rewrote the field and left the
 * sibling alone, their text is printed for every count: we cannot inflect
 * "Watch us live", and the sibling's *default* belongs to wording they
 * replaced.
 */
export function resolveCountedCopy<F extends readonly CopyField[]>(
  fields: F,
  lang: string,
  key: CountedKeys<F>,
  count: number,
  settings?: Readonly<Record<string, unknown>> | null,
  fallback?: Readonly<Record<string, unknown>> | null,
): string {
  const copy: Readonly<Record<string, string>> = resolveCopy(fields, lang, settings, fallback)
  const form = pluralForm(lang, count)
  const sibling = form ? `${key}${form}` : null
  if (!sibling || !(sibling in copy)) return copy[key]
  return filled(settings?.[key]) && !filled(settings?.[sibling]) ? copy[key] : copy[sibling]
}

/** The sibling suffix for a count, or null for the field itself. */
function pluralForm(lang: string, count: number): 'One' | 'Few' | null {
  let category: string
  try {
    category = new Intl.PluralRules(lang).select(count)
  } catch {
    // Not a locale tag Intl knows: the rule every language here shares.
    category = count === 1 ? 'one' : 'other'
  }
  return category === 'one' ? 'One' : category === 'few' ? 'Few' : null
}

/**
 * The default text of one field for one locale — what the admin shows as a
 * placeholder so an editor can see what the page currently says before
 * overriding it.
 */
export function defaultFor(field: CopyField, lang: string): string {
  return field.defaults[lang] ?? field.defaults.en
}

/**
 * Substitute `{name}` tokens. Templates stay templates in the registry (the
 * band edits "Booking request — {date}", not a date), and the consumer fills
 * them in at render time.
 */
export function fillCopy(template: string, values: Readonly<Record<string, string | number>>): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in values ? String(values[name]) : match,
  )
}
