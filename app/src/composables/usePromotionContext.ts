import { inject, provide, type InjectionKey } from 'vue'
import type { PlacementStatus } from '@/types/promotion'
import type { PlacementRow } from '@/utils/promotion'
import type { PromotionStore } from './usePromotion'

/**
 * What every part of the Promotion screen shares: one set of queries and
 * mutations (a row calling usePromotion() itself would add a list observer
 * per row), and the one details modal the view hosts.
 */
export interface PromotionContext {
  store: PromotionStore
  /** Open the details modal; `status` pre-selects a step ("It's live"). */
  openDetails: (row: PlacementRow, status?: PlacementStatus) => void
}

const PROMOTION: InjectionKey<PromotionContext> = Symbol('promotion')

export function providePromotion(context: PromotionContext): void {
  provide(PROMOTION, context)
}

export function usePromotionContext(): PromotionContext {
  const context = inject(PROMOTION)
  if (!context) throw new Error('usePromotionContext() needs PromotionBoard above it') // i18n-ignore: a wiring error for the developer, never shown
  return context
}
