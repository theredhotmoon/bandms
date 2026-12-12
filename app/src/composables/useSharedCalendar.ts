import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { fetchSharedCalendar, saveSharedCalendar } from '@/api/bandProfile'
import { useAuth } from './useAuth'

const SHARED_CALENDAR_KEY = ['admin-shared-calendar'] as const

/** The band-wide shared calendar's feed URL, edited on the Band Calendar page. */
export function useSharedCalendar() {
  const { token } = useAuth()
  const queryClient = useQueryClient()

  const query = useQuery({
    queryKey: SHARED_CALENDAR_KEY,
    queryFn: () => fetchSharedCalendar(token.value!),
    enabled: () => token.value !== null,
  })

  const save = useMutation({
    mutationFn: (url: string | null) => saveSharedCalendar(token.value!, url),
    // The endpoint answers with what it stored, so no refetch is needed.
    onSuccess: (data) => queryClient.setQueryData(SHARED_CALENDAR_KEY, data),
  })

  return { query, save }
}
