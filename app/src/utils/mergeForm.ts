import { deepEqual } from '@/utils/deepEqual'

/**
 * A form's state after fresh data arrives under it: fields still equal to the
 * baseline take the incoming value, fields the user changed keep theirs.
 *
 * Taking everything would drop unsaved edits; taking nothing would leave stale
 * values in fields the user never touched, and a whole-form save would then
 * write them back over someone else's change.
 */
export function mergeForm<T extends object>(current: T, baseline: T, incoming: T): T {
  const merged = { ...incoming }
  for (const key of Object.keys(incoming) as (keyof T)[]) {
    if (!deepEqual(current[key], baseline[key])) merged[key] = current[key]
  }
  return merged
}
