import { computed, type ComputedRef } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { fetchModules } from '@/api/website-modules'
import type { ModuleSwitches } from '@/utils/adminNav'
import { useAuth } from './useAuth'

/**
 * Which website modules are switched on, for the admin menu.
 *
 * Shares the ['website-modules'] query with the Website Modules page (and the
 * Comments switch, which invalidates it too), so switching a module off there
 * updates the menu at once, with no request of its own.
 *
 * Admins only: /api/admin/modules is admin-guarded, and no other role sees a
 * gated screen. Until the answer arrives — or if it fails — the map is empty,
 * which means "everything on": see ModuleSwitches.
 */
export function useModuleSwitches(): ComputedRef<ModuleSwitches> {
  const { token, isAdmin } = useAuth()
  const query = useQuery({
    queryKey: ['website-modules'],
    queryFn: () => fetchModules(token.value!),
    enabled: () => token.value !== null && isAdmin.value,
  })
  return computed(() => Object.fromEntries((query.data.value?.data ?? []).map(m => [m.slug, m.enabled])))
}
