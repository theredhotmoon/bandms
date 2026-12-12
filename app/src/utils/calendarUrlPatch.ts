/**
 * The `calendar_url` part of a band-member save.
 *
 * The API sends `calendar_url` only to an admin and to the member it belongs
 * to — it is usually a Google "secret address", and the members list is a
 * public route. A record fetched without those rights simply has no key. The
 * API keeps a field a save leaves out, so the form must leave it out too
 * unless it actually knew the value: sending the blank it rendered would
 * wipe the stored link.
 *
 * - new member (no record) or a record that carried the key → send it, blank as null
 * - record without the key, field still blank → send nothing
 * - record without the key, field typed into → send the typed value
 */
export function calendarUrlPatch(
  initial: { calendar_url?: string | null } | null | undefined,
  value: string,
): { calendar_url?: string | null } {
  const known = !initial || 'calendar_url' in initial
  if (known) return { calendar_url: value || null }
  return value ? { calendar_url: value } : {}
}
