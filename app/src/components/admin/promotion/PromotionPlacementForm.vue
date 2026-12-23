<script setup lang="ts">
import { reactive, watch } from 'vue'
import { useDirtyGuard, useModalGuard } from '@/composables/useDirtyGuard'
import { PLACEMENT_STATUSES, PLACEMENT_VERDICTS, type PlacementRow } from '@/utils/promotion'
import type { PlacementStatus, PlacementVerdict, PromotionPlacementPayload } from '@/types/promotion'

/** Everything about one posting: status, the post's link, verdict and note. */
const props = defineProps<{
  row: PlacementRow
  /** A step chosen on the row ("It's live"): pre-selected, saved with the rest. */
  status?: PlacementStatus
  loading?: boolean
  errors?: Record<string, string[]>
}>()

const emit = defineEmits<{ submit: [PromotionPlacementPayload]; cancel: [] }>()

const form = reactive({
  status: 'planned' as PlacementStatus,
  body: '',
  post_url: '',
  verdict: '' as PlacementVerdict | '',
  note: '',
})

const { isDirty, markClean } = useDirtyGuard(() => form)
const { cancel } = useModalGuard(isDirty, () => emit('cancel'))

// Keyed on the placement's id, not on `row`: the board rebuilds every row
// object whenever the logbook refetches (window focus, a counted click), and
// re-baselining then would wipe what the admin is typing, with no prompt.
watch(() => props.row.placement.id, () => {
  const row = props.row
  form.status = row.placement.status
  form.body = row.placement.body ?? ''
  form.post_url = row.placement.post_url ?? ''
  form.verdict = row.placement.verdict ?? ''
  form.note = row.placement.note ?? ''
  markClean()
  // After the baseline, so a pre-selected step counts as an unsaved change.
  if (props.status) form.status = props.status
}, { immediate: true })

function submit(): void {
  emit('submit', {
    status: form.status,
    body: form.body.trim() || null,
    post_url: form.post_url.trim() || null,
    // Only a live post holds a verdict; the API drops it on leaving live.
    ...(form.status === 'live' ? { verdict: form.verdict === '' ? null : form.verdict } : {}),
    note: form.note.trim() || null,
  })
}
</script>

<template>
  <form class="flex flex-col gap-4" @submit.prevent="submit">
    <div>
      <label class="field-label" for="promo-form-body">{{ $t('content.promotion.version.label') }}</label>
      <textarea id="promo-form-body" v-model="form.body" rows="6" maxlength="10000" class="field-input" data-testid="promo-form-body" :placeholder="row.announcement.body ?? ''" />
      <p class="field-hint">{{ $t('content.promotion.version.fieldHint') }}</p>
      <p v-if="errors?.body" class="field-error">{{ errors.body[0] }}</p>
    </div>

    <div>
      <label class="field-label" for="promo-status">{{ $t('content.promotion.details.status') }}</label>
      <select id="promo-status" v-model="form.status" class="field-input" data-testid="promo-form-status">
        <option v-for="s in PLACEMENT_STATUSES" :key="s" :value="s">{{ $t(`content.promotion.status.${s}`) }}</option>
      </select>
      <p class="field-hint">{{ $t('content.promotion.details.statusHint') }}</p>
      <p v-if="errors?.status" class="field-error">{{ errors.status[0] }}</p>
    </div>

    <div>
      <label class="field-label" for="promo-post-url">{{ $t('content.promotion.details.postUrl') }}</label>
      <input id="promo-post-url" v-model="form.post_url" type="url" inputmode="url" maxlength="2048" class="field-input" data-testid="promo-form-post-url" :placeholder="$t('content.promotion.details.postUrlPlaceholder')" />
      <p class="field-hint">{{ $t('content.promotion.details.postUrlHint') }}</p>
      <p v-if="errors?.post_url" class="field-error">{{ errors.post_url[0] }}</p>
    </div>

    <div>
      <label class="field-label" for="promo-verdict">{{ $t('content.promotion.details.verdict') }}</label>
      <select id="promo-verdict" v-model="form.verdict" class="field-input" :disabled="form.status !== 'live'" data-testid="promo-form-verdict">
        <option value="">{{ $t('content.promotion.verdict.none') }}</option>
        <option v-for="v in PLACEMENT_VERDICTS" :key="v" :value="v">{{ $t(`content.promotion.verdict.${v}`) }}</option>
      </select>
      <p v-if="form.status !== 'live'" class="field-hint">{{ $t('content.promotion.details.verdictHint') }}</p>
      <p v-if="errors?.verdict" class="field-error">{{ errors.verdict[0] }}</p>
    </div>

    <div>
      <label class="field-label" for="promo-note">{{ $t('content.promotion.details.note') }}</label>
      <textarea id="promo-note" v-model="form.note" rows="3" maxlength="2000" class="field-input" :placeholder="$t('content.promotion.details.notePlaceholder')" />
      <p v-if="errors?.note" class="field-error">{{ errors.note[0] }}</p>
    </div>

    <div v-if="row.placement.go_url">
      <label class="field-label" for="promo-go-url">{{ $t('content.promotion.details.goUrl') }}</label>
      <input id="promo-go-url" :value="row.placement.go_url" readonly class="field-input" @focus="($event.target as HTMLInputElement).select()" />
    </div>

    <div class="flex gap-2 justify-end pt-1">
      <button type="button" class="btn-ghost" @click="cancel()">{{ $t('common.actions.cancel') }}</button>
      <button type="submit" :disabled="loading" class="btn-primary" data-testid="promo-form-save">
        {{ loading ? $t('common.actions.saving') : $t('common.actions.save') }}
      </button>
    </div>
  </form>
</template>

<style scoped src="../form-styles.css" />
