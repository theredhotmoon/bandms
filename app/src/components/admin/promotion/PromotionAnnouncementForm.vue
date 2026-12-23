<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useDirtyGuard, useModalGuard } from '@/composables/useDirtyGuard'
import { useAssistantCapabilities } from '@/composables/useAssistant'
import { usePromotionLinkPreview } from '@/composables/usePromotion'
import { fillFromPreview, groupsInCountry, isWebUrl } from '@/utils/promotion'
import PromotionCountryFilter from './PromotionCountryFilter.vue'
import PromotionCountryTags from './PromotionCountryTags.vue'
import type { PromotionAnnouncement, PromotionAnnouncementPayload, PromotionGroup } from '@/types/promotion'

/**
 * The announcement and the groups it goes to. On an edit only groups it is
 * not in yet are offered: a second posting in the same group is "Post again"
 * on its row, never a second tick.
 *
 * The link comes first: pasting one reads the page's title and description
 * into the name and the post text, so the rest of the form starts filled.
 */
const props = defineProps<{
  initial?: PromotionAnnouncement | null
  groups: PromotionGroup[]
  loading?: boolean
  errors?: Record<string, string[]>
}>()

const emit = defineEmits<{ submit: [PromotionAnnouncementPayload]; cancel: [] }>()

const form = reactive({ title: '', body: '', ai_rules: '', target_url: '', group_ids: [] as number[] })

const { isDirty, markClean } = useDirtyGuard(() => form)
const { cancel } = useModalGuard(isDirty, () => emit('cancel'))

// Rules for a rewrite nobody can run would be a field that does nothing.
const { capabilities } = useAssistantCapabilities()

const offered = computed(() => {
  const placed = new Set(props.initial?.placements.map(p => p.group_id))
  return props.groups.filter(g => !g.archived && !placed.has(g.id))
})

const country = ref('')
// A ticked group stays on the list whatever the filter says: it will be
// planned on save, so it must not be out of sight.
const listed = computed(() => {
  const matching = new Set(groupsInCountry(offered.value, country.value))
  return offered.value.filter(g => matching.has(g) || form.group_ids.includes(g.id))
})

// The API names the offending tick (`group_ids.0`), e.g. a group archived in
// another tab since this list loaded. Shown under the list whichever it was.
const groupError = computed(() => {
  const key = Object.keys(props.errors ?? {}).find(k => k === 'group_ids' || k.startsWith('group_ids.'))
  return key ? props.errors?.[key]?.[0] : undefined
})

// Declared above the watcher: it runs at once, on mount, and resets the note.
const preview = usePromotionLinkPreview()
type PreviewNote = 'filled' | 'kept' | 'empty' | 'failed'
const PREVIEW_NOTES: Record<PreviewNote, string> = {
  filled: 'content.promotion.announcements.fields.previewFilled',
  kept: 'content.promotion.announcements.fields.previewKept',
  empty: 'content.promotion.announcements.fields.previewEmpty',
  failed: 'content.promotion.announcements.fields.previewFailed',
}
const previewNote = ref<PreviewNote | null>(null)
const previewable = computed(() => isWebUrl(form.target_url))

watch(() => props.initial, (announcement) => {
  form.title = announcement?.title ?? ''
  form.body = announcement?.body ?? ''
  form.ai_rules = announcement?.ai_rules ?? ''
  form.target_url = announcement?.target_url ?? ''
  form.group_ids = []
  country.value = ''
  previewNote.value = null
  markClean()
}, { immediate: true })

async function fillFromLink(): Promise<void> {
  const url = form.target_url.trim()
  // No early return while another link is being read: a second paste must
  // be read too, and the check below drops the answer for the first.
  if (!isWebUrl(url)) return
  previewNote.value = null
  try {
    const page = await preview.mutateAsync(url)
    // The answer describes `url`; the field may hold another one by now.
    if (form.target_url.trim() !== url) return
    const next = fillFromPreview(form, page)
    form.title = next.title
    form.body = next.body
    if (next.filled.length) previewNote.value = 'filled'
    else previewNote.value = page.title || page.description ? 'kept' : 'empty'
  } catch {
    // Not a save error: the form still works, typed by hand.
    if (form.target_url.trim() === url) previewNote.value = 'failed'
  }
}

/**
 * A paste or a drop into the link field fills the form. On `input`, not on
 * `paste`: a paste event fires before the text is in the field, and a
 * microtask (nextTick) still runs before the browser inserts it.
 */
function onLinkInput(event: Event): void {
  previewNote.value = null
  const how = (event as InputEvent).inputType
  if (how !== 'insertFromPaste' && how !== 'insertFromDrop') return
  // v-model's own listener may not have run yet.
  form.target_url = (event.target as HTMLInputElement).value
  void fillFromLink()
}

function submit(): void {
  emit('submit', {
    title: form.title.trim(),
    body: form.body.trim() || null,
    ai_rules: form.ai_rules.trim() || null,
    target_url: form.target_url.trim() || null,
    group_ids: [...form.group_ids],
  })
}
</script>

<template>
  <form class="flex flex-col gap-4" @submit.prevent="submit">
    <div>
      <label class="field-label" for="promo-ann-target">{{ $t('content.promotion.announcements.fields.target') }}</label>
      <div class="pa-link">
        <input id="promo-ann-target" v-model="form.target_url" type="url" inputmode="url" maxlength="2048" class="field-input" data-testid="promo-ann-target" :placeholder="$t('content.promotion.announcements.fields.targetPlaceholder')" @input="onLinkInput" />
        <button
          type="button"
          class="btn-ghost pa-fill"
          :disabled="!previewable || preview.isPending.value"
          :title="$t('content.promotion.announcements.fields.previewHint')"
          data-testid="promo-ann-preview"
          @click="fillFromLink"
        >{{ preview.isPending.value ? $t('content.promotion.announcements.fields.previewing') : $t('content.promotion.announcements.fields.preview') }}</button>
      </div>
      <p v-if="previewNote" class="field-hint" :class="{ 'pa-warn': previewNote === 'failed' }" role="status" data-testid="promo-ann-preview-note" :data-note="previewNote">{{ $t(PREVIEW_NOTES[previewNote]) }}</p>
      <p class="field-hint">{{ $t('content.promotion.announcements.fields.targetHint') }}</p>
      <p v-if="errors?.target_url" class="field-error">{{ errors.target_url[0] }}</p>
    </div>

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

    <div v-if="capabilities.rewrite">
      <label class="field-label" for="promo-ann-rules">{{ $t('content.promotion.version.rules') }}</label>
      <textarea id="promo-ann-rules" v-model="form.ai_rules" rows="3" maxlength="2000" class="field-input" data-testid="promo-ann-rules" :placeholder="$t('content.promotion.version.rulesPlaceholder')" />
      <p class="field-hint">{{ $t('content.promotion.version.rulesHint') }}</p>
      <p v-if="errors?.ai_rules" class="field-error">{{ errors.ai_rules[0] }}</p>
    </div>

    <div>
      <span class="field-label">{{ initial ? $t('content.promotion.announcements.fields.moreGroups') : $t('content.promotion.announcements.fields.groups') }}</span>
      <p v-if="!groups.length" class="field-hint">{{ $t('content.promotion.announcements.fields.noGroups') }}</p>
      <p v-else-if="!offered.length" class="field-hint">{{ $t('content.promotion.announcements.fields.allPlaced') }}</p>
      <PromotionCountryFilter v-model="country" :groups="offered" class="pa-country" />
      <div v-if="offered.length" class="checkbox-list pa-groups">
        <label v-for="group in listed" :key="group.id" class="checkbox-item" data-testid="promo-ann-group">
          <input v-model="form.group_ids" type="checkbox" :value="group.id" />
          <span>{{ group.name }} <PromotionCountryTags :countries="group.countries" /><span class="pa-note" data-testid="promo-ann-group-posts"> · {{ group.posts ? $t('content.promotion.groups.postCount', { n: group.posts }, group.posts) : $t('content.promotion.groups.noPosts') }}</span><span v-if="group.membership === 'requested'" class="pa-wait"> · {{ $t('content.promotion.joining.badge') }}</span><span v-if="group.notes" class="pa-note"> — {{ group.notes }}</span></span>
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
.pa-country { margin-bottom: 0.5rem; }
.pa-note { color: var(--c-94a3b8); }
.pa-wait { color: var(--c-fbbf24); }
.pa-link { display: flex; gap: 0.5rem; align-items: stretch; }
.pa-link .field-input { flex: 1; min-width: 0; }
.pa-fill { white-space: nowrap; flex-shrink: 0; }
.pa-fill:disabled { opacity: 0.45; cursor: not-allowed; }
.pa-warn { color: var(--c-f87171); }
</style>
