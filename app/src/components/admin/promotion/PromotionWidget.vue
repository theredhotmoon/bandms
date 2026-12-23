<script setup lang="ts">
import { computed } from 'vue'
import { usePromotionSummary } from '@/composables/usePromotion'
import { adminUrl } from '@/config/admin'

/** The dashboard's line about the logbook; silent while nothing is waiting. */
const summary = usePromotionSummary()
const waiting = computed(() => {
  const data = summary.data.value
  return data && (data.pending || data.due || data.joining) ? data : null
})
</script>

<template>
  <section v-if="waiting" class="pw" data-testid="promotion-widget">
    <div class="pw-title">{{ $t('dashboard.promotion.title') }}</div>
    <p class="pw-counts">
      <span data-testid="promotion-widget-pending">{{ $t('dashboard.promotion.pending', { n: waiting.pending }) }}</span>
      · <span data-testid="promotion-widget-due">{{ $t('dashboard.promotion.due', { n: waiting.due }) }}</span>
      <template v-if="waiting.joining">· <span data-testid="promotion-widget-joining">{{ $t('dashboard.promotion.joining', { n: waiting.joining }) }}</span></template>
    </p>
    <RouterLink :to="adminUrl('promotion')" class="pw-link">{{ $t('dashboard.promotion.open') }}</RouterLink>
  </section>
</template>

<style scoped>
.pw { display: flex; flex-direction: column; gap: 0.3rem; padding: 1rem 1.25rem; border: 1px solid var(--c-333333); border-radius: var(--radius-card); background: var(--c-141414); }
.pw-title { font-size: var(--fs-xs); text-transform: uppercase; letter-spacing: 0.08em; color: var(--c-94a3b8); }
.pw-counts { font-size: var(--fs-sm); color: var(--c-e2e8f0); }
.pw-link { align-self: flex-start; font-size: var(--fs-sm); color: var(--c-e2e8f0); text-decoration: underline; }
</style>
