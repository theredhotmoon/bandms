<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { toast } from 'vue-sonner'
import AdminModal from '@/components/admin/AdminModal.vue'
import ConfirmDialog from '@/components/admin/ConfirmDialog.vue'
import SortHeader from '@/components/admin/SortHeader.vue'
import TableToolbar from '@/components/admin/TableToolbar.vue'
import PromotionCountryFilter from './PromotionCountryFilter.vue'
import PromotionCountryTags from './PromotionCountryTags.vue'
import PromotionGroupForm from './PromotionGroupForm.vue'
import PromotionPlacementRow from './PromotionPlacementRow.vue'
import { usePromotionContext } from '@/composables/usePromotionContext'
import { useTableControls } from '@/composables/useTableControls'
import { useUiLang } from '@/composables/useUiLang'
import { formatShortDate } from '@/utils/formatDate'
import { reportSaveError } from '@/utils/formErrors'
import { GROUP_VIEWS, groupScore, groupsInCountry, groupsInView, type GroupView, type PlacementRow } from '@/utils/promotion'
import type { PromotionGroup, PromotionGroupPayload } from '@/types/promotion'

/** The directory and the scorecard in one table: "post here again?". */
const props = defineProps<{ groups: PromotionGroup[]; rows: PlacementRow[] }>()

const { t } = useI18n()
const { uiLang } = useUiLang()
const { store } = usePromotionContext()

type ScoredGroup = PromotionGroup & { score: number }

const showArchived = ref(false)
const hasArchived = computed(() => props.groups.some(g => g.archived))
const visible = computed(() => props.groups.filter(g => showArchived.value || !g.archived))
const country = ref('')
const view = ref<GroupView>('all') // i18n-ignore: view id, not copy
const scored = computed<ScoredGroup[]>(() => groupsInView(groupsInCountry(visible.value, country.value), view.value)
  .map(g => ({ ...g, score: groupScore(g) })))

const tc = useTableControls<ScoredGroup>({
  data: scored,
  searchFn: (g, q) => g.name.toLowerCase().includes(q) || (g.notes ?? '').toLowerCase().includes(q),
  defaultSort: 'score',
  defaultDir: 'desc',
  perPage: 50,
})

const expanded = ref<number | null>(null)
const history = computed(() => props.rows
  .filter(r => r.placement.group_id === expanded.value)
  .sort((a, b) => b.placement.id - a.placement.id))

const showModal = ref(false)
const editing = ref<PromotionGroup | null>(null)
const fieldErrors = ref<Record<string, string[]>>({})
const confirmDelete = ref<PromotionGroup | null>(null)

function open(group: PromotionGroup | null): void {
  editing.value = group
  fieldErrors.value = {}
  showModal.value = true
}

async function submit(payload: PromotionGroupPayload): Promise<void> {
  fieldErrors.value = {}
  try {
    if (editing.value) {
      await store.updateGroup.mutateAsync({ id: editing.value.id, payload })
      toast.success(t('content.promotion.groups.updated'))
    } else {
      await store.createGroup.mutateAsync(payload)
      toast.success(t('content.promotion.groups.created'))
    }
    showModal.value = false
  } catch (e) {
    reportSaveError(e, t('common.state.somethingWentWrong'), fieldErrors)
  }
}

async function setArchived(group: PromotionGroup, archived: boolean): Promise<void> {
  try {
    await store.updateGroup.mutateAsync({ id: group.id, payload: { archived } })
    toast.success(t(archived ? 'content.promotion.groups.archived' : 'content.promotion.groups.restored'))
  } catch (e) {
    reportSaveError(e, t('content.promotion.actions.failed'))
  }
}

async function markJoined(group: PromotionGroup): Promise<void> {
  try {
    await store.updateGroup.mutateAsync({ id: group.id, payload: { membership: 'member' } })
    toast.success(t('content.promotion.joining.done', { group: group.name }))
  } catch (e) {
    reportSaveError(e, t('content.promotion.actions.failed'))
  }
}

async function remove(): Promise<void> {
  if (!confirmDelete.value) return
  try {
    await store.removeGroup.mutateAsync(confirmDelete.value.id)
    toast.success(t('content.promotion.groups.deleted'))
    confirmDelete.value = null
  } catch (e) {
    reportSaveError(e, t('common.state.deleteFailed'))
  }
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="flex items-center justify-between gap-4">
      <label v-if="hasArchived" class="checkbox-item">
        <input v-model="showArchived" type="checkbox" />
        {{ $t('content.promotion.groups.showArchived') }}
      </label>
      <span v-else />
      <button type="button" class="btn-add-primary" data-testid="promo-group-add" @click="open(null)">{{ $t('content.promotion.groups.add') }}</button>
    </div>

    <div class="table-card">
      <TableToolbar v-model:search="tc.search.value" :total="tc.rawTotal.value" :showing="tc.total.value">
        <template #filters>
          <select v-model="view" class="filter-select" data-testid="promo-group-view" :aria-label="$t('content.promotion.groups.view.label')">
            <option v-for="v in GROUP_VIEWS" :key="v" :value="v">{{ $t(`content.promotion.groups.view.${v}`) }}</option>
          </select>
          <PromotionCountryFilter v-model="country" :groups="visible" />
        </template>
      </TableToolbar>

      <div v-if="!tc.paginated.value.length" class="empty-state">
        {{ tc.rawTotal.value ? $t('content.promotion.groups.noMatch') : $t('content.promotion.groups.empty') }}
      </div>
      <div v-else class="pg-scroll">
        <table class="w-full">
          <thead>
            <tr class="pg-head">
              <SortHeader :label="$t('content.promotion.groups.cols.name')" sort-key="name" :current="tc.sortKey.value" :dir="tc.sortDir.value" @sort="tc.toggleSort" />
              <SortHeader :label="$t('content.promotion.groups.cols.score')" :title="$t('content.promotion.groups.cols.scoreHint')" sort-key="score" right :current="tc.sortKey.value" :dir="tc.sortDir.value" @sort="tc.toggleSort" />
              <SortHeader :label="$t('content.promotion.groups.cols.posts')" sort-key="posts" right :current="tc.sortKey.value" :dir="tc.sortDir.value" @sort="tc.toggleSort" />
              <SortHeader :label="$t('content.promotion.groups.cols.rejected')" sort-key="rejected" right :current="tc.sortKey.value" :dir="tc.sortDir.value" @sort="tc.toggleSort" />
              <SortHeader :label="$t('content.promotion.groups.cols.conversations')" sort-key="conversations" right :current="tc.sortKey.value" :dir="tc.sortDir.value" @sort="tc.toggleSort" />
              <SortHeader :label="$t('content.promotion.groups.cols.leads')" sort-key="leads" right :current="tc.sortKey.value" :dir="tc.sortDir.value" @sort="tc.toggleSort" />
              <SortHeader :label="$t('content.promotion.groups.cols.clicks')" sort-key="clicks" right :current="tc.sortKey.value" :dir="tc.sortDir.value" @sort="tc.toggleSort" />
              <SortHeader :label="$t('content.promotion.groups.cols.last')" sort-key="last_posted_at" :current="tc.sortKey.value" :dir="tc.sortDir.value" @sort="tc.toggleSort" />
              <th class="th text-right">{{ $t('content.promotion.groups.cols.actions') }}</th>
            </tr>
          </thead>
          <tbody>
            <template v-for="group in tc.paginated.value" :key="group.id">
              <tr class="table-row" data-testid="promo-group" :data-group="group.name">
                <td class="td pg-group">
                  <button
                    type="button"
                    class="pg-name"
                    :aria-expanded="expanded === group.id"
                    :aria-label="$t('content.promotion.groups.showHistory', { group: group.name })"
                    @click="expanded = expanded === group.id ? null : group.id"
                  >{{ group.name }}</button>
                  <span v-if="group.membership === 'requested'" class="pg-tag pg-tag--waiting" data-testid="promo-group-joining">{{ $t('content.promotion.joining.badge') }}</span>
                  <span v-if="!group.posts" class="pg-tag" data-testid="promo-group-unposted">{{ $t('content.promotion.groups.noPosts') }}</span>
                  <span v-if="group.is_moderated" class="pg-tag">{{ $t('content.promotion.groups.moderatedBadge') }}</span>
                  <span v-if="group.archived" class="pg-tag pg-tag--archived">{{ $t('content.promotion.groups.archivedBadge') }}</span>
                  <div v-if="group.countries.length" class="pg-countries"><PromotionCountryTags :countries="group.countries" /></div>
                  <p v-if="group.notes" class="pg-notes">{{ group.notes }}</p>
                  <a class="pg-link" :href="group.url" target="_blank" rel="noopener noreferrer">{{ $t('content.promotion.actions.openGroup') }} ↗</a>
                </td>
                <td class="td pg-num pg-score" data-col="score">{{ group.score }}</td>
                <td class="td pg-num" data-col="posts">{{ group.posts }}</td>
                <td class="td pg-num" data-col="rejected">{{ group.rejected }}</td>
                <td class="td pg-num" data-col="conversations">{{ group.conversations }}</td>
                <td class="td pg-num" data-col="leads">{{ group.leads }}</td>
                <td class="td pg-num" data-col="clicks">{{ group.clicks }}</td>
                <td class="td pg-date">{{ formatShortDate(group.last_posted_at, uiLang, 'instant') }}</td>
                <td class="td text-right pg-actions">
                  <button v-if="group.membership === 'requested'" type="button" class="btn-edit" data-testid="promo-group-joined" @click="markJoined(group)">{{ $t('content.promotion.joining.joined') }}</button>
                  <button type="button" class="btn-edit" data-testid="promo-group-edit" @click="open(group)">{{ $t('common.actions.edit') }}</button>
                  <button v-if="group.posts || rows.some(r => r.placement.group_id === group.id)" type="button" class="btn-edit" data-testid="promo-group-archive" @click="setArchived(group, !group.archived)">
                    {{ group.archived ? $t('content.promotion.groups.restore') : $t('content.promotion.groups.archive') }}
                  </button>
                  <button v-else type="button" class="btn-delete" data-testid="promo-group-delete" @click="confirmDelete = group">{{ $t('common.actions.delete') }}</button>
                </td>
              </tr>
              <tr v-if="expanded === group.id">
                <td class="pg-history" colspan="9">
                  <p v-if="!history.length" class="empty-state">{{ $t('content.promotion.groups.noHistory') }}</p>
                  <PromotionPlacementRow v-for="row in history" v-else :key="row.placement.id" :row="row" heading="announcement" />
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>
    </div>

    <AdminModal :open="showModal" :title="editing ? $t('content.promotion.groups.editTitle') : $t('content.promotion.groups.newTitle')" @close="showModal = false">
      <PromotionGroupForm :initial="editing" :loading="store.createGroup.isPending.value || store.updateGroup.isPending.value" :errors="fieldErrors" @submit="submit" @cancel="showModal = false" />
    </AdminModal>

    <ConfirmDialog
      :open="confirmDelete !== null"
      :message="$t('content.promotion.groups.deleteMessage')"
      :loading="store.removeGroup.isPending.value"
      @confirm="remove"
      @cancel="confirmDelete = null"
    />
  </div>
</template>

<style scoped src="../../../views/admin/admin-table.css" />
<style scoped src="../form-styles.css" />
<style scoped>
.pg-scroll { overflow-x: auto; }
.pg-head { border-bottom: 1px solid var(--c-222222); }
.pg-name { font-weight: 600; color: var(--c-e2e8f0); text-align: left; text-decoration: underline; text-underline-offset: 0.2em; cursor: pointer; }
.pg-tag { margin-left: 0.5rem; font-size: var(--fs-2xs); text-transform: uppercase; letter-spacing: 0.05em; color: var(--c-94a3b8); }
.pg-tag--archived, .pg-tag--waiting { color: var(--c-fbbf24); }
.pg-countries { margin-top: 0.3rem; }
.pg-notes { margin-top: 0.2rem; font-size: var(--fs-xs); color: var(--c-94a3b8); max-width: 28rem; }
.pg-num { text-align: right; font-variant-numeric: tabular-nums; color: var(--c-cbd5e1); }
.pg-score { font-weight: 700; color: var(--c-e2e8f0); }
.pg-date { font-size: var(--fs-xs); color: var(--c-94a3b8); white-space: nowrap; }
.pg-actions { white-space: nowrap; }
.pg-group { min-width: 15rem; }
.pg-link { display: inline-block; margin-top: 0.3rem; font-size: var(--fs-xs); color: var(--c-94a3b8); text-decoration: underline; text-underline-offset: 0.2em; }
.pg-link:hover { color: var(--c-e2e8f0); }
.pg-history { padding: 0 0 0 1rem; background: var(--c-141414); border-bottom: 1px solid var(--c-222222); }
</style>
