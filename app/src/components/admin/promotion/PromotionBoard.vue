<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { toast } from 'vue-sonner'
import AdminModal from '@/components/admin/AdminModal.vue'
import PromotionAnnouncements from './PromotionAnnouncements.vue'
import PromotionGroups from './PromotionGroups.vue'
import PromotionPlacementForm from './PromotionPlacementForm.vue'
import PromotionToCheck from './PromotionToCheck.vue'
import { usePromotion } from '@/composables/usePromotion'
import { providePromotion } from '@/composables/usePromotionContext'
import { reportSaveError } from '@/utils/formErrors'
import { joiningGroups, placementRows, toCheck, type PlacementRow } from '@/utils/promotion'
import type { PlacementStatus, PromotionPlacementPayload } from '@/types/promotion'

/**
 * The Promotion screen: three tabs over one set of queries, and the one
 * details modal every row opens.
 */
const TABS = ['check', 'announcements', 'groups'] as const // i18n-ignore: tab ids, not copy
type Tab = typeof TABS[number]

const { t } = useI18n()
const store = usePromotion()

const tab = ref<Tab>('check') // i18n-ignore: tab id
const groups = computed(() => store.groups.data.value ?? [])
const announcements = computed(() => store.announcements.data.value ?? [])
const rows = computed(() => placementRows(announcements.value, groups.value))
const waiting = computed(() => {
  const lists = toCheck(rows.value)
  return lists.pending.length + lists.due.length + joiningGroups(groups.value).length
})

const loading = computed(() => store.groups.isPending.value || store.announcements.isPending.value)
const failed = computed(() => store.groups.isError.value || store.announcements.isError.value)

const detailsId = ref<number | null>(null)
const detailsStatus = ref<PlacementStatus | undefined>()
const detailsErrors = ref<Record<string, string[]>>({})
// Looked up by id, so the modal follows the row through a refetch.
const details = computed<PlacementRow | null>(() => rows.value.find(r => r.placement.id === detailsId.value) ?? null)

providePromotion({
  store,
  openDetails(row, status) {
    detailsErrors.value = {}
    detailsStatus.value = status
    detailsId.value = row.placement.id
  },
})

async function saveDetails(payload: PromotionPlacementPayload): Promise<void> {
  if (detailsId.value === null) return
  detailsErrors.value = {}
  try {
    await store.updatePlacement.mutateAsync({ id: detailsId.value, payload })
    toast.success(t('content.promotion.details.saved'))
    detailsId.value = null
  } catch (e) {
    reportSaveError(e, t('content.promotion.actions.failed'), detailsErrors)
  }
}
</script>

<template>
  <div class="p-8">
    <h1 class="pb-title">{{ $t('content.promotion.title') }}</h1>
    <p class="pb-subtitle">{{ $t('content.promotion.subtitle') }}</p>

    <div class="pb-tabs" role="tablist">
      <button
        v-for="id in TABS"
        :key="id"
        type="button"
        role="tab"
        class="pb-tab"
        :class="{ 'pb-tab--active': tab === id }"
        :aria-selected="tab === id"
        :data-testid="`promo-tab-${id}`"
        @click="tab = id"
      >
        {{ $t(`content.promotion.tabs.${id}`) }}
        <span v-if="id === 'check' && waiting" class="pb-count" data-testid="promo-waiting">{{ waiting }}</span>
      </button>
    </div>

    <p v-if="loading" class="pb-state">{{ $t('common.state.loading') }}</p>
    <p v-else-if="failed" class="pb-state pb-state--error">{{ $t('content.promotion.loadFailed') }}</p>
    <template v-else>
      <PromotionToCheck v-if="tab === 'check'" :rows="rows" :groups="groups" />
      <PromotionAnnouncements v-else-if="tab === 'announcements'" :announcements="announcements" :groups="groups" />
      <PromotionGroups v-else :groups="groups" :rows="rows" />
    </template>

    <AdminModal
      :open="details !== null"
      :title="details ? $t('content.promotion.details.title', { announcement: details.announcement.title, group: details.group?.name ?? $t('content.promotion.unknownGroup') }) : ''"
      @close="detailsId = null"
    >
      <PromotionPlacementForm
        v-if="details"
        :row="details"
        :status="detailsStatus"
        :loading="store.updatePlacement.isPending.value"
        :errors="detailsErrors"
        @submit="saveDetails"
        @cancel="detailsId = null"
      />
    </AdminModal>
  </div>
</template>

<style scoped>
.pb-title { font-size: var(--fs-lg); font-weight: 600; color: var(--c-e2e8f0); }
.pb-subtitle { margin-top: 0.35rem; max-width: 46rem; font-size: var(--fs-sm); line-height: 1.5; color: var(--c-94a3b8); }
.pb-tabs { display: flex; flex-wrap: wrap; gap: 0.25rem; margin: 1.5rem 0 1.25rem; border-bottom: 1px solid var(--c-222222); }
.pb-tab { display: inline-flex; align-items: center; gap: 0.4rem; padding: 0.55rem 0.9rem; font-size: var(--fs-sm); font-weight: 500; color: var(--c-94a3b8); border-bottom: 2px solid transparent; margin-bottom: -1px; cursor: pointer; }
.pb-tab:hover { color: var(--c-e2e8f0); }
.pb-tab--active { color: var(--c-e2e8f0); border-bottom-color: var(--c-e2e8f0); }
.pb-count { min-width: 1.25rem; padding: 0 0.35rem; border-radius: 999px; font-size: var(--fs-2xs); font-weight: 700; line-height: 1.25rem; text-align: center; background: var(--c-1c1107); color: var(--c-fbbf24); }
.pb-state { padding: 2rem 0; font-size: var(--fs-sm); color: var(--c-94a3b8); }
.pb-state--error { color: var(--c-f87171); }
</style>
