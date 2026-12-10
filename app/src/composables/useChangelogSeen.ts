import { computed, ref, watch, type ComputedRef } from 'vue'
import { hasUnseenChanges } from '@/utils/changelog'
import { useAuth } from './useAuth'

/** Per account, like the menu's folds: a shared laptop must not clear the dot for the next person. */
const keyFor = (userId: number | string | undefined): string => `bandms.admin.changelogSeenCount.${userId ?? 'anon'}` // i18n-ignore: localStorage key

function read(key: string): string | null {
  try { return localStorage.getItem(key) } catch { return null }
}

// Module-level, so the page marking the log as read clears the sidebar's dot
// in the same render rather than on the next navigation.
const lastSeen = ref<string | null>(null)

/**
 * Whether CHANGELOG.md has entries this user has not seen on "What's new".
 * `__CHANGELOG_COUNT__` is baked in by vite.config.ts, so the check costs
 * nothing and never loads the file itself.
 */
export function useChangelogSeen(): { unseen: ComputedRef<boolean>; markSeen: () => void } {
  const { user } = useAuth()
  const key = computed(() => keyFor(user.value?.id))
  // Re-read when the account changes (it may load after the shell mounts).
  watch(key, k => { lastSeen.value = read(k) }, { immediate: true })

  const unseen = computed(() => hasUnseenChanges(__CHANGELOG_COUNT__, lastSeen.value))
  function markSeen(): void {
    if (__CHANGELOG_COUNT__ <= 0) return
    lastSeen.value = String(__CHANGELOG_COUNT__)
    try { localStorage.setItem(key.value, lastSeen.value) } catch { /* private mode: the dot comes back next visit */ }
  }
  return { unseen, markSeen }
}
