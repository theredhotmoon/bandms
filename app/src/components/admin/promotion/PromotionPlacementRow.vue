<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { toast } from 'vue-sonner'
import PromotionStatusBadge from './PromotionStatusBadge.vue'
import { usePromotionContext } from '@/composables/usePromotionContext'
import { reportSaveError } from '@/utils/formErrors'
import { PLACEMENT_VERDICTS, copyText, daysSince, openUrl, type PlacementRow } from '@/utils/promotion'
import type { PlacementVerdict } from '@/types/promotion'

/**
 * One posting, with the next step as a button. `heading` picks what the row
 * is named after: the group (inside an announcement), the announcement
 * (inside a group) or both (the to-check list).
 */
const props = defineProps<{ row: PlacementRow; heading: 'group' | 'announcement' | 'both' }>()

const { t } = useI18n()
const { store, openDetails } = usePromotionContext()

const placement = computed(() => props.row.placement)
const groupName = computed(() => props.row.group?.name ?? t('content.promotion.unknownGroup'))
const link = computed(() => openUrl(props.row))

const when = computed(() => {
  const live = placement.value.status === 'live'
  const days = daysSince(live ? placement.value.live_at : placement.value.posted_at)
  if (days === null) return ''
  const ago = days === 0 ? t('content.promotion.days.today') : t('content.promotion.days.ago', { n: days }, days)
  return t(live ? 'content.promotion.liveWhen' : 'content.promotion.postedWhen', { when: ago })
})

async function run(work: Promise<unknown>): Promise<void> {
  try {
    await work
  } catch (e) {
    reportSaveError(e, t('content.promotion.actions.failed'))
  }
}

async function copy(): Promise<void> {
  try {
    await navigator.clipboard.writeText(copyText(props.row))
    toast.success(t('content.promotion.actions.copied'))
  } catch {
    toast.error(t('content.promotion.actions.copyFailed'))
  }
}

function setVerdict(event: Event): void {
  const value = (event.target as HTMLSelectElement).value
  run(store.updatePlacement.mutateAsync({
    id: placement.value.id,
    payload: { verdict: value === '' ? null : value as PlacementVerdict },
  }))
}
</script>

<template>
  <div class="pr" data-testid="promo-row" :data-status="placement.status">
    <div class="pr-main">
      <span class="pr-name">{{ heading === 'announcement' ? row.announcement.title : groupName }}</span>
      <span v-if="heading === 'both'" class="pr-sub">{{ row.announcement.title }}</span>
      <span v-if="heading !== 'announcement' && row.group?.notes && placement.status === 'planned'" class="pr-sub">{{ row.group.notes }}</span>
    </div>

    <div class="pr-meta">
      <PromotionStatusBadge :status="placement.status" />
      <span v-if="when">{{ when }}</span>
      <span v-if="placement.go_url && placement.status !== 'planned'" data-testid="promo-clicks">{{ $t('content.promotion.clicks', { n: placement.clicks }, placement.clicks) }}</span>
      <span v-if="placement.note" class="pr-note">{{ placement.note }}</span>
    </div>

    <div class="pr-actions">
      <template v-if="placement.status === 'planned'">
        <button type="button" class="btn-edit" data-testid="promo-copy" :title="$t('content.promotion.actions.copyHint')" @click="copy">{{ $t('content.promotion.actions.copy') }}</button>
        <a v-if="row.group" class="btn-edit" :href="row.group.url" target="_blank" rel="noopener noreferrer">{{ $t('content.promotion.actions.openGroup') }}</a>
        <button type="button" class="btn-edit pr-step" data-testid="promo-posted" @click="run(store.markPosted.mutateAsync(placement.id))">{{ $t('content.promotion.actions.posted') }}</button>
        <button type="button" class="btn-delete" data-testid="promo-remove" @click="run(store.removePlacement.mutateAsync(placement.id))">{{ $t('content.promotion.actions.remove') }}</button>
      </template>

      <template v-else>
        <a v-if="link" class="btn-edit" :href="link" target="_blank" rel="noopener noreferrer">{{ placement.post_url ? $t('content.promotion.actions.openPost') : $t('content.promotion.actions.openGroup') }}</a>

        <template v-if="placement.status === 'pending'">
          <button type="button" class="btn-edit pr-step" data-testid="promo-live" @click="openDetails(row, 'live')">{{ $t('content.promotion.actions.live') }}</button>
          <button type="button" class="btn-delete" data-testid="promo-rejected" @click="run(store.updatePlacement.mutateAsync({ id: placement.id, payload: { status: 'rejected' } }))">{{ $t('content.promotion.actions.rejected') }}</button>
        </template>

        <select
          v-if="placement.status === 'live'"
          class="filter-select"
          data-testid="promo-verdict"
          :value="placement.verdict ?? ''"
          :aria-label="$t('content.promotion.actions.setVerdict', { group: groupName })"
          @change="setVerdict"
        >
          <option value="">{{ $t('content.promotion.verdict.none') }}</option>
          <option v-for="v in PLACEMENT_VERDICTS" :key="v" :value="v">{{ $t(`content.promotion.verdict.${v}`) }}</option>
        </select>

        <button v-if="placement.status !== 'pending'" type="button" class="btn-edit" data-testid="promo-repost" @click="run(store.repost.mutateAsync(placement.id))">{{ $t('content.promotion.actions.repost') }}</button>
        <button type="button" class="btn-edit" data-testid="promo-details" @click="openDetails(row)">{{ $t('content.promotion.actions.details') }}</button>
      </template>
    </div>
  </div>
</template>

<style scoped src="../../../views/admin/admin-table.css" />
<style scoped>
.pr {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 1rem;
  padding: 0.75rem 1rem;
  border-top: 1px solid var(--c-222222);
}
.pr:first-child { border-top: 0; }
.pr-main { display: flex; flex-direction: column; gap: 0.15rem; flex: 1 1 14rem; min-width: 0; }
.pr-name { font-size: var(--fs-sm); font-weight: 600; color: var(--c-e2e8f0); overflow-wrap: anywhere; }
.pr-sub { font-size: var(--fs-xs); color: var(--c-94a3b8); overflow-wrap: anywhere; }
.pr-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 0.35rem 0.75rem; flex: 1 1 14rem; font-size: var(--fs-xs); color: var(--c-94a3b8); }
.pr-note { font-style: italic; overflow-wrap: anywhere; }
.pr-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 0.375rem; }
.pr-actions .btn-edit { margin-right: 0; text-decoration: none; }
.pr-step { border-color: var(--c-4ade80); color: var(--c-4ade80); }
</style>
