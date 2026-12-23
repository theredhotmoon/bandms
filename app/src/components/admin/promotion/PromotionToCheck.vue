<script setup lang="ts">
import { computed } from 'vue'
import PromotionPlacementRow from './PromotionPlacementRow.vue'
import { toCheck, type PlacementRow } from '@/utils/promotion'

/** What is waiting on the admin: approvals to chase, live posts to judge. */
const props = defineProps<{ rows: PlacementRow[] }>()

const lists = computed(() => toCheck(props.rows))
</script>

<template>
  <div class="flex flex-col gap-6">
    <p v-if="!lists.pending.length && !lists.due.length" class="table-card empty-state" data-testid="promo-check-empty">{{ $t('content.promotion.check.empty') }}</p>

    <section v-if="lists.pending.length" data-testid="promo-check-pending">
      <h2 class="section-title">{{ $t('content.promotion.check.pendingTitle') }}</h2>
      <p class="field-hint tc-hint">{{ $t('content.promotion.check.pendingHint') }}</p>
      <div class="table-card">
        <PromotionPlacementRow v-for="row in lists.pending" :key="row.placement.id" :row="row" heading="both" />
      </div>
    </section>

    <section v-if="lists.due.length" data-testid="promo-check-due">
      <h2 class="section-title">{{ $t('content.promotion.check.dueTitle') }}</h2>
      <p class="field-hint tc-hint">{{ $t('content.promotion.check.dueHint') }}</p>
      <div class="table-card">
        <PromotionPlacementRow v-for="row in lists.due" :key="row.placement.id" :row="row" heading="both" />
      </div>
    </section>
  </div>
</template>

<style scoped src="../../../views/admin/admin-table.css" />
<style scoped src="../form-styles.css" />
<style scoped>
.tc-hint { margin: 0 0 0.6rem; }
</style>
