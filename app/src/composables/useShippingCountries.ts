import { computed } from 'vue'
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { fetchShippingCountries, updateShippingCountries } from '@/api/shop'
import { useAuth } from './useAuth'

const KEY = ['shop-shipping-countries'] as const

/** Where the shop ships to — edited in the Shop page's Shipping modal, read by checkout. */
export function useShippingCountries() {
  const { token } = useAuth()
  const qc = useQueryClient()

  const query = useQuery({
    queryKey: KEY,
    queryFn: () => fetchShippingCountries(token.value!),
    enabled: computed(() => !!token.value),
  })

  const save = useMutation({
    mutationFn: (countries: string[]) => updateShippingCountries(token.value!, countries),
    // The endpoint answers with what it stored, so no refetch is needed.
    onSuccess: (data) => qc.setQueryData(KEY, data),
  })

  return { query, save }
}
