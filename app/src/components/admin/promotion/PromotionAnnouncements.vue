<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { toast } from 'vue-sonner'
import AdminModal from '@/components/admin/AdminModal.vue'
import ConfirmDialog from '@/components/admin/ConfirmDialog.vue'
import PromotionAnnouncementForm from './PromotionAnnouncementForm.vue'
import PromotionPlacementRow from './PromotionPlacementRow.vue'
import { usePromotionContext } from '@/composables/usePromotionContext'
import { reportSaveError } from '@/utils/formErrors'
import { announcementTotals, clearedByEdit, placementRows } from '@/utils/promotion'
import type { PromotionAnnouncement, PromotionAnnouncementPayload, PromotionGroup } from '@/types/promotion'

/** Each announcement with its round: one row per group it goes to. */
const props = defineProps<{ announcements: PromotionAnnouncement[]; groups: PromotionGroup[] }>()

const { t } = useI18n()
const { store } = usePromotionContext()

const showArchived = ref(false)
const showModal = ref(false)
const editing = ref<PromotionAnnouncement | null>(null)
const fieldErrors = ref<Record<string, string[]>>({})
const confirmDelete = ref<PromotionAnnouncement | null>(null)
/** An edit held back until the admin agrees to lose the group texts it clears. */
const confirmClear = ref<{ payload: PromotionAnnouncementPayload; groups: string } | null>(null)

const hasArchived = computed(() => props.announcements.some(a => a.archived))
const cards = computed(() => props.announcements
  .filter(a => showArchived.value || !a.archived)
  .map(announcement => ({
    announcement,
    totals: announcementTotals(announcement),
    rows: placementRows([announcement], props.groups),
  })))

const saving = computed(() =>
  store.createAnnouncement.isPending.value || store.updateAnnouncement.isPending.value || store.placeAnnouncement.isPending.value)

function open(announcement: PromotionAnnouncement | null): void {
  editing.value = announcement
  fieldErrors.value = {}
  showModal.value = true
}

function submit(payload: PromotionAnnouncementPayload): void {
  // The announcement as it is now, not as it was when the form opened: a
  // version may have been written since (another tab, a refetch).
  const current = props.announcements.find(a => a.id === editing.value?.id)
  const cleared = current ? clearedByEdit(current, payload) : []
  if (!cleared.length) {
    void save(payload)
    return
  }
  const names = new Map(props.groups.map(g => [g.id, g.name]))
  confirmClear.value = {
    payload,
    groups: cleared.map(p => names.get(p.group_id) ?? t('content.promotion.unknownGroup')).join(', '),
  }
}

function saveAndClear(): void {
  const held = confirmClear.value
  confirmClear.value = null
  if (held) void save(held.payload)
}

async function save({ group_ids: groupIds = [], ...fields }: PromotionAnnouncementPayload): Promise<void> {
  fieldErrors.value = {}
  try {
    if (editing.value) {
      const id = editing.value.id
      await store.updateAnnouncement.mutateAsync({ id, payload: fields })
      if (groupIds.length) await store.placeAnnouncement.mutateAsync({ id, groupIds })
      toast.success(t('content.promotion.announcements.updated'))
    } else {
      await store.createAnnouncement.mutateAsync({ ...fields, group_ids: groupIds })
      toast.success(t('content.promotion.announcements.created'))
    }
    showModal.value = false
  } catch (e) {
    reportSaveError(e, t('common.state.somethingWentWrong'), fieldErrors)
  }
}

async function setArchived(announcement: PromotionAnnouncement, archived: boolean): Promise<void> {
  try {
    await store.updateAnnouncement.mutateAsync({ id: announcement.id, payload: { archived } })
    toast.success(t(archived ? 'content.promotion.announcements.archived' : 'content.promotion.announcements.restored'))
  } catch (e) {
    reportSaveError(e, t('content.promotion.actions.failed'))
  }
}

async function remove(): Promise<void> {
  if (!confirmDelete.value) return
  try {
    await store.removeAnnouncement.mutateAsync(confirmDelete.value.id)
    toast.success(t('content.promotion.announcements.deleted'))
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
        {{ $t('content.promotion.announcements.showArchived') }}
      </label>
      <span v-else />
      <button type="button" class="btn-add-primary" data-testid="promo-ann-add" @click="open(null)">{{ $t('content.promotion.announcements.add') }}</button>
    </div>

    <p v-if="!cards.length" class="table-card empty-state">{{ $t('content.promotion.announcements.empty') }}</p>

    <article v-for="card in cards" :key="card.announcement.id" class="table-card" data-testid="promo-announcement">
      <header class="an-head">
        <div class="an-title">
          <h2>{{ card.announcement.title }}</h2>
          <p class="an-meta">
            <span v-if="card.announcement.archived" class="an-archived">{{ $t('content.promotion.announcements.archivedBadge') }}</span>
            <span>{{ $t('content.promotion.announcements.summary', { groups: card.totals.groups }, card.totals.groups) }}</span>
            <span>{{ $t('content.promotion.announcements.postedCount', { n: card.totals.posted }) }}</span>
            <span v-if="card.announcement.target_url">{{ $t('content.promotion.clicks', { n: card.totals.clicks }, card.totals.clicks) }}</span>
            <span v-else>{{ $t('content.promotion.announcements.noTarget') }}</span>
          </p>
        </div>
        <div class="an-actions">
          <button type="button" class="btn-edit" data-testid="promo-ann-edit" @click="open(card.announcement)">{{ $t('common.actions.edit') }}</button>
          <button v-if="card.totals.posted" type="button" class="btn-edit" data-testid="promo-ann-archive" @click="setArchived(card.announcement, !card.announcement.archived)">
            {{ card.announcement.archived ? $t('content.promotion.announcements.restore') : $t('content.promotion.announcements.archive') }}
          </button>
          <button v-else type="button" class="btn-delete" data-testid="promo-ann-delete" @click="confirmDelete = card.announcement">{{ $t('common.actions.delete') }}</button>
        </div>
      </header>

      <p v-if="!card.rows.length" class="empty-state">{{ $t('content.promotion.announcements.noPlacements') }}</p>
      <PromotionPlacementRow v-for="row in card.rows" v-else :key="row.placement.id" :row="row" heading="group" />
    </article>

    <AdminModal :open="showModal" :title="editing ? $t('content.promotion.announcements.editTitle') : $t('content.promotion.announcements.newTitle')" @close="showModal = false">
      <PromotionAnnouncementForm :initial="editing" :groups="groups" :loading="saving" :errors="fieldErrors" @submit="submit" @cancel="showModal = false" />
    </AdminModal>

    <ConfirmDialog
      :open="confirmDelete !== null"
      :message="$t('content.promotion.announcements.deleteMessage')"
      :loading="store.removeAnnouncement.isPending.value"
      @confirm="remove"
      @cancel="confirmDelete = null"
    />

    <!-- Asked over the open form (AdminModal paints at 50); Cancel goes back to it with the edit intact. -->
    <ConfirmDialog
      :open="confirmClear !== null"
      :z-index="51"
      :title="$t('content.promotion.version.clearTitle')"
      :message="$t('content.promotion.version.clearMessage', { groups: confirmClear?.groups ?? '' })"
      :confirm-label="$t('content.promotion.version.clearConfirm')"
      @confirm="saveAndClear"
      @cancel="confirmClear = null"
    />
  </div>
</template>

<style scoped src="../../../views/admin/admin-table.css" />
<style scoped src="../form-styles.css" />
<style scoped>
.an-head { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 0.75rem 1rem; padding: 1rem; border-bottom: 1px solid var(--c-222222); }
.an-title { min-width: 0; flex: 1 1 16rem; }
.an-title h2 { font-size: var(--fs-base); font-weight: 600; color: var(--c-e2e8f0); overflow-wrap: anywhere; }
.an-meta { display: flex; flex-wrap: wrap; gap: 0.25rem 0.75rem; margin-top: 0.25rem; font-size: var(--fs-xs); color: var(--c-94a3b8); }
.an-archived { color: var(--c-fbbf24); }
.an-actions { display: flex; flex-wrap: wrap; gap: 0.375rem; }
.an-actions .btn-edit { margin-right: 0; }
</style>
