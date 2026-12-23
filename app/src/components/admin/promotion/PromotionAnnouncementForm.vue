<script setup lang="ts">
import { computed, reactive, watch } from 'vue'
import { useDirtyGuard, useModalGuard } from '@/composables/useDirtyGuard'
import type { PromotionAnnouncement, PromotionAnnouncementPayload, PromotionGroup } from '@/types/promotion'

/**
 * The announcement and the groups it goes to. On an edit only groups it is
 * not in yet are offered: a second posting in the same group is "Post again"
 * on its row, never a second tick.
 */
const props = defineProps<{
  initial?: PromotionAnnouncement | null
  groups: PromotionGroup[]
  loading?: boolean
  errors?: Record<string, string[]>
}>()

const emit = defineEmits<{ submit: [PromotionAnnouncementPayload]; cancel: [] }>()

const form = reactive({ title: '', body: '', target_url: '', group_ids: [] as number[] })

const { isDirty, markClean } = useDirtyGuard(() => form)
const { cancel } = useModalGuard(isDirty, () => emit('cancel'))

const offered = computed(() => {
  const placed = new Set(props.initial?.placements.map(p => p.group_id))
  return props.groups.filter(g => !g.archived && !placed.has(g.id))
})

// The API names the offending tick (`group_ids.0`), e.g. a group archived in
// another tab since this list loaded. Shown under the list whichever it was.
const groupError = computed(() => {
  const key = Object.keys(props.errors ?? {}).find(k => k === 'group_ids' || k.startsWith('group_ids.'))
  return key ? props.errors?.[key]?.[0] : undefined
})

watch(() => props.initial, (announcement) => {
  form.title = announcement?.title ?? ''
  form.body = announcement?.body ?? ''
  form.target_url = announcement?.target_url ?? ''
  form.group_ids = []
  markClean()
}, { immediate: true })

function submit(): void {
  emit('submit', {
    title: form.title.trim(),
    body: form.body.trim() || null,
    target_url: form.target_url.trim() || null,
    group_ids: [...form.group_ids],
  })
}
</script>

<template>
  <form class="flex flex-col gap-4" @submit.prevent="submit">
    <div>
      <label class="field-label" for="promo-ann-title">{{ $t('content.promotion.announcements.fields.title') }} <span class="field-req">*</span></label>
      <input id="promo-ann-title" v-model="form.title" required maxlength="160" class="field-input" data-testid="promo-ann-title" :placeholder="$t('content.promotion.announcements.fields.titlePlaceholder')" />
      <p class="field-hint">{{ $t('content.promotion.announcements.fields.titleHint') }}</p>
      <p v-if="errors?.title" class="field-error">{{ errors.title[0] }}</p>
    </div>

    <div>
      <label class="field-label" for="promo-ann-body">{{ $t('content.promotion.announcements.fields.body') }}</label>
      <textarea id="promo-ann-body" v-model="form.body" rows="7" maxlength="10000" class="field-input" data-testid="promo-ann-body" />
      <p class="field-hint">{{ $t('content.promotion.announcements.fields.bodyHint') }}</p>
      <p v-if="errors?.body" class="field-error">{{ errors.body[0] }}</p>
    </div>

    <div>
      <label class="field-label" for="promo-ann-target">{{ $t('content.promotion.announcements.fields.target') }}</label>
      <input id="promo-ann-target" v-model="form.target_url" type="url" inputmode="url" maxlength="2048" class="field-input" data-testid="promo-ann-target" :placeholder="$t('content.promotion.announcements.fields.targetPlaceholder')" />
      <p class="field-hint">{{ $t('content.promotion.announcements.fields.targetHint') }}</p>
      <p v-if="errors?.target_url" class="field-error">{{ errors.target_url[0] }}</p>
    </div>

    <div>
      <span class="field-label">{{ initial ? $t('content.promotion.announcements.fields.moreGroups') : $t('content.promotion.announcements.fields.groups') }}</span>
      <p v-if="!groups.length" class="field-hint">{{ $t('content.promotion.announcements.fields.noGroups') }}</p>
      <p v-else-if="!offered.length" class="field-hint">{{ $t('content.promotion.announcements.fields.allPlaced') }}</p>
      <div v-else class="checkbox-list pa-groups">
        <label v-for="group in offered" :key="group.id" class="checkbox-item" data-testid="promo-ann-group">
          <input v-model="form.group_ids" type="checkbox" :value="group.id" />
          <span>{{ group.name }}<span v-if="group.notes" class="pa-note"> — {{ group.notes }}</span></span>
        </label>
      </div>
      <p v-if="groupError" class="field-error" data-testid="promo-ann-group-error">{{ groupError }}</p>
    </div>

    <div class="flex gap-2 justify-end pt-1">
      <button type="button" class="btn-ghost" @click="cancel()">{{ $t('common.actions.cancel') }}</button>
      <button type="submit" :disabled="loading" class="btn-primary" data-testid="promo-ann-save">
        {{ loading ? $t('common.actions.saving') : (initial ? $t('common.actions.update') : $t('common.actions.create')) }}
      </button>
    </div>
  </form>
</template>

<style scoped src="../form-styles.css" />
<style scoped>
.pa-groups { max-height: 14rem; }
.pa-note { color: var(--c-94a3b8); }
</style>
