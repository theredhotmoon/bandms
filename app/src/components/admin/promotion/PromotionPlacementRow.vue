<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { toast } from 'vue-sonner'
import PromotionStatusBadge from './PromotionStatusBadge.vue'
import { useAssistantCapabilities } from '@/composables/useAssistant'
import { usePromotionContext } from '@/composables/usePromotionContext'
import { reportSaveError } from '@/utils/formErrors'
import { PLACEMENT_VERDICTS, copyText, daysSince, needsVersion, openUrl, type PlacementRow } from '@/utils/promotion'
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

const { capabilities } = useAssistantCapabilities()
const canWrite = computed(() => capabilities.value.rewrite)
const writing = ref(false)

/** Have this group's own wording written; null (and a toast) when that failed. */
async function writeVersion(): Promise<PlacementRow | null> {
  writing.value = true
  try {
    return { ...props.row, placement: await store.writeVariant.mutateAsync(placement.value.id) }
  } catch (e) {
    reportSaveError(e, t('content.promotion.version.failed'))
    return null
  } finally {
    writing.value = false
  }
}

async function copy(): Promise<void> {
  if (writing.value) return
  const wanted = needsVersion(props.row, canWrite.value)
  const written = wanted ? await writeVersion() : null
  try {
    await navigator.clipboard.writeText(copyText(written ?? props.row))
    if (written) toast.success(t('content.promotion.version.copied'))
    // The assistant being down must not stop the band posting: the text as
    // written is copied, and the toast says that is what happened.
    else if (wanted) toast.warning(t('content.promotion.version.copiedOriginal'))
    else toast.success(t('content.promotion.actions.copied'))
  } catch {
    // Writing takes a few seconds, and a browser may by then refuse the
    // clipboard to a click that old. A written version is saved: a second
    // click copies it at once.
    if (written) toast.info(t('content.promotion.version.ready'))
    else toast.error(t('content.promotion.actions.copyFailed'))
  }
}

async function rewrite(): Promise<void> {
  if (!writing.value && await writeVersion()) toast.success(t('content.promotion.version.written'))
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
      <p v-if="placement.body" class="pr-text" data-testid="promo-version" :title="$t('content.promotion.version.label')">{{ placement.body }}</p>
    </div>

    <div class="pr-meta">
      <PromotionStatusBadge :status="placement.status" />
      <span v-if="when">{{ when }}</span>
      <span v-if="placement.go_url && placement.status !== 'planned'" data-testid="promo-clicks">{{ $t('content.promotion.clicks', { n: placement.clicks }, placement.clicks) }}</span>
      <span v-if="placement.note" class="pr-note">{{ placement.note }}</span>
    </div>

    <div class="pr-actions">
      <template v-if="placement.status === 'planned'">
        <button type="button" class="btn-edit" data-testid="promo-copy" :disabled="writing" :title="needsVersion(row, canWrite) ? $t('content.promotion.version.copyHint') : $t('content.promotion.actions.copyHint')" @click="copy">{{ writing ? $t('content.promotion.version.writing') : $t('content.promotion.actions.copy') }}</button>
        <button v-if="canWrite && placement.body" type="button" class="btn-edit" data-testid="promo-rewrite" :disabled="writing" @click="rewrite">{{ $t('content.promotion.version.again') }}</button>
        <button type="button" class="btn-edit" data-testid="promo-edit-text" :disabled="writing" :title="$t('content.promotion.version.editHint')" @click="openDetails(row)">{{ $t('content.promotion.version.edit') }}</button>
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
.pr-text { margin-top: 0.25rem; padding-left: 0.6rem; border-left: 2px solid var(--c-333333); font-size: var(--fs-xs); line-height: 1.5; color: var(--c-cbd5e1); white-space: pre-line; overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
.pr-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 0.375rem; }
.pr-actions .btn-edit { margin-right: 0; text-decoration: none; }
.pr-step { border-color: var(--c-4ade80); color: var(--c-4ade80); }
</style>
