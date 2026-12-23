<script setup lang="ts">
import type { PlacementStatus } from '@/types/promotion'

defineProps<{ status: PlacementStatus }>()
</script>

<template>
  <span class="ps-badge" :class="`ps-badge--${status}`" :data-status="status">{{ $t(`content.promotion.status.${status}`) }}</span>
</template>

<style scoped>
.ps-badge {
  display: inline-block;
  padding: 0.15rem 0.5rem;
  border-radius: 0.25rem;
  font-size: var(--fs-2xs);
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  white-space: nowrap;
}
.ps-badge--planned  { background: var(--c-1a1a1a); color: var(--c-94a3b8); }
.ps-badge--pending  { background: var(--c-1c1107); color: var(--c-fbbf24); }
.ps-badge--live     { background: var(--c-052e16); color: var(--c-4ade80); }
.ps-badge--rejected { background: var(--c-3f1010); color: var(--c-f87171); }
</style>
