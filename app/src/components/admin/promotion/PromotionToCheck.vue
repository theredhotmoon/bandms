<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { toast } from 'vue-sonner'
import PromotionPlacementRow from './PromotionPlacementRow.vue'
import { usePromotionContext } from '@/composables/usePromotionContext'
import { reportSaveError } from '@/utils/formErrors'
import { daysSince, joiningGroups, toCheck, type PlacementRow } from '@/utils/promotion'
import type { PromotionGroup } from '@/types/promotion'

/**
 * What is waiting on the admin: groups to be let into, approvals to chase,
 * live posts to judge.
 */
const props = defineProps<{ rows: PlacementRow[]; groups: PromotionGroup[] }>()

const { t } = useI18n()
const { store } = usePromotionContext()

const lists = computed(() => toCheck(props.rows))
const joining = computed(() => joiningGroups(props.groups))

function asked(group: PromotionGroup): string {
  const days = daysSince(group.join_requested_at)
  if (days === null) return ''
  return t('content.promotion.joining.asked', {
    when: days === 0 ? t('content.promotion.days.today') : t('content.promotion.days.ago', { n: days }, days),
  })
}

async function markJoined(group: PromotionGroup): Promise<void> {
  try {
    await store.updateGroup.mutateAsync({ id: group.id, payload: { membership: 'member' } })
    toast.success(t('content.promotion.joining.done', { group: group.name }))
  } catch (e) {
    reportSaveError(e, t('content.promotion.actions.failed'))
  }
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <p v-if="!lists.pending.length && !lists.due.length && !joining.length" class="table-card empty-state" data-testid="promo-check-empty">{{ $t('content.promotion.check.empty') }}</p>

    <section v-if="joining.length" data-testid="promo-check-joining">
      <h2 class="section-title">{{ $t('content.promotion.joining.title') }}</h2>
      <p class="field-hint tc-hint">{{ $t('content.promotion.joining.hint') }}</p>
      <div class="table-card">
        <div v-for="group in joining" :key="group.id" class="tc-join" data-testid="promo-join-row" :data-group="group.name">
          <div class="tc-join-main">
            <span class="tc-join-name">{{ group.name }}</span>
            <span v-if="asked(group)" class="tc-join-when">{{ asked(group) }}</span>
          </div>
          <div class="tc-join-actions">
            <a class="btn-edit" :href="group.url" target="_blank" rel="noopener noreferrer">{{ $t('content.promotion.actions.openGroup') }}</a>
            <button type="button" class="btn-edit tc-join-step" data-testid="promo-joined" @click="markJoined(group)">{{ $t('content.promotion.joining.joined') }}</button>
          </div>
        </div>
      </div>
    </section>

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
.tc-join { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem 1rem; padding: 0.75rem 1rem; border-top: 1px solid var(--c-222222); }
.tc-join:first-child { border-top: 0; }
.tc-join-main { display: flex; flex-direction: column; gap: 0.15rem; min-width: 0; }
.tc-join-name { font-size: var(--fs-sm); font-weight: 600; color: var(--c-e2e8f0); overflow-wrap: anywhere; }
.tc-join-when { font-size: var(--fs-xs); color: var(--c-94a3b8); }
.tc-join-actions { display: flex; flex-wrap: wrap; gap: 0.375rem; }
.tc-join-actions .btn-edit { margin-right: 0; text-decoration: none; }
.tc-join-step { border-color: var(--c-4ade80); color: var(--c-4ade80); }
</style>
