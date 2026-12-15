<script setup lang="ts">
import { ref, reactive, computed, watch } from 'vue'
import { useDirtyGuard, useModalGuard } from '@/composables/useDirtyGuard'
import ImageDropZone from './ImageDropZone.vue'
import UploadProgressBar from './UploadProgressBar.vue'
import { useI18n } from 'vue-i18n'
import TranslatedSlugInput from './TranslatedSlugInput.vue'
import TranslatedField from './TranslatedField.vue'
import { LOCALES, bagHasText, compactBag, emptyBag, slugPayload, type Lang } from '@/locales'
import { useContentLocales } from '@/composables/useContentLocales'
import type { BatchAlbumUploadMeta } from '@/types/album'
import type { Concert } from '@/types/concert'
import type { Venue } from '@/types/venue'
import type { Tag } from '@/types/tag'
import TagQuickAdd from '@/components/admin/forms/TagQuickAdd.vue'
import { pushUnique } from '@/utils/pushUnique'
import type { UploadProgress } from '@/api/albums'
import { useTagLabel } from '@/composables/useTagLabel'

const tagName = useTagLabel()
const props = defineProps<{
  venues: Venue[]
  concerts: Concert[]
  tags: Tag[]
  uploading?: boolean
  progress?: UploadProgress | null
}>()

const emit = defineEmits<{
  upload: [files: { file: File; caption: string }[], meta: BatchAlbumUploadMeta]
  cancel: []
}>()

const pendingFiles = ref<{ file: File; caption: string }[]>([])
const slugAuto = ref<Partial<Record<Lang, boolean>>>({})

const { t } = useI18n()
const { primary } = useContentLocales()
const titlePlaceholder = (l: Lang): string => t('media.batchUpload.albumTitlePlaceholder', {}, { locale: l })

const meta = reactive({
  title:        emptyBag(),
  slug:         emptyBag(),
  description:  '',
  venue_id:     '' as string,
  concert_id:   '' as string,
  taken_at:     '',
  published_at: new Date().toISOString().slice(0, 16),
  show_in_gallery: true,
  tag_ids:      [] as number[],
})

watch(() => meta.concert_id, (id) => {
  if (!id) return
  const concert = props.concerts.find((c) => String(c.id) === id)
  if (concert?.date) {
    meta.taken_at = concert.date + 'T00:00'
    // Date and venue read the same in every language: fill the band's
    // first language only, and let the public site fall back to it.
    if (!bagHasText(meta.title)) {
      meta.title = { ...meta.title, [primary.value]: concert.date + (concert.venue?.name ? ` — ${concert.venue.name}` : '') }
    }
  }
})

function toggleTag(id: number) {
  const idx = meta.tag_ids.indexOf(id)
  if (idx === -1) meta.tag_ids.push(id)
  else meta.tag_ids.splice(idx, 1)
}

// Files count as changes too: a picked photo is as much a draft as a typed title.
const { isDirty } = useDirtyGuard(() => ({ ...meta, files: pendingFiles.value.length }))
const { cancel } = useModalGuard(isDirty, () => emit('cancel'))

const canUpload = computed(() =>
  pendingFiles.value.length > 0 && bagHasText(meta.title) && !props.uploading,
)
const progressPct = computed(() => props.progress?.percent ?? 0)

function submit() {
  emit('upload',
    pendingFiles.value,
    {
      title:        compactBag(meta.title),
      slug:         slugPayload(meta.slug, slugAuto.value),
      description:  meta.description.trim() || null,
      venue_id:     meta.venue_id ? parseInt(meta.venue_id) : null,
      concert_id:   meta.concert_id ? parseInt(meta.concert_id) : null,
      taken_at:     meta.taken_at || null,
      published_at: meta.published_at || null,
      show_in_gallery: meta.show_in_gallery,
      tag_ids:      meta.tag_ids,
    },
  )
}
</script>

<template>
  <div class="batch-upload">

    <!-- Album metadata -->
    <div class="album-meta">
      <div class="meta-full">
        <label class="field-label">{{ $t('media.batchUpload.albumTitle') }} <span style="color:var(--c-f87171);">*</span></label>
        <TranslatedField
          v-model="meta.title"
          kind="input"
          field-key="album.title"
          :label="$t('media.batchUpload.albumTitle')"
          :placeholders="Object.fromEntries(LOCALES.map(l => [l, titlePlaceholder(l)]))"
          :maxlength="255"
          required
        />
      </div>
      <div class="meta-full">
        <label class="field-label">{{ $t('common.fields.slug') }}</label>
        <!-- Each locale's slug follows that locale's title. -->
        <TranslatedSlugInput
          v-model="meta.slug"
          v-model:auto="slugAuto"
          :sources="meta.title"
        />
      </div>
      <div class="meta-row">
        <div class="meta-field">
          <label class="field-label">{{ $t('media.batchUpload.concert') }}</label>
          <select v-model="meta.concert_id" class="field-input">
            <option value="">{{ $t('media.batchUpload.none') }}</option>
            <option v-for="c in concerts" :key="c.id" :value="String(c.id)">
              {{ c.date }} — {{ c.venue?.name }}
            </option>
          </select>
        </div>
        <div class="meta-field">
          <label class="field-label">{{ $t('media.batchUpload.venue') }}</label>
          <select v-model="meta.venue_id" class="field-input">
            <option value="">{{ $t('media.batchUpload.none') }}</option>
            <option v-for="v in venues" :key="v.id" :value="String(v.id)">{{ v.name }}</option>
          </select>
        </div>
      </div>
      <div class="meta-row">
        <div class="meta-field">
          <label class="field-label">{{ $t('media.batchUpload.takenAt') }}</label>
          <input v-model="meta.taken_at" type="datetime-local" class="field-input" />
        </div>
        <div class="meta-field">
          <label class="field-label">{{ $t('media.batchUpload.publishAt') }}</label>
          <input v-model="meta.published_at" type="datetime-local" class="field-input" />
        </div>
      </div>
      <label class="gallery-toggle">
        <input v-model="meta.show_in_gallery" type="checkbox" data-testid="album-show-in-gallery" />
        <span>
          <span class="gallery-toggle-text">{{ $t('media.photos.showInGallery') }}</span>
          <span class="gallery-toggle-hint">{{ $t('media.photos.showInGalleryHint') }}</span>
        </span>
      </label>
      <div>
        <label class="field-label">{{ $t('media.batchUpload.description') }}</label>
        <textarea v-model="meta.description" class="field-input" rows="2" :placeholder="$t('media.batchUpload.descriptionPlaceholder')" />
      </div>
      <div>
        <div class="field-label-row">
          <label class="field-label">{{ $t('media.batchUpload.tags') }}</label>
          <TagQuickAdd @created="pushUnique(meta.tag_ids, $event.id)" />
        </div>
        <div class="checkbox-list">
          <label v-for="t in tags" :key="t.id" class="checkbox-item">
            <input type="checkbox" :checked="meta.tag_ids.includes(t.id)" @change="toggleTag(t.id)" />
            <span>{{ tagName(t) }}</span>
          </label>
        </div>
      </div>
    </div>

    <div class="section-divider">{{ $t('media.batchUpload.photos') }}</div>

    <ImageDropZone :uploading="uploading" @change="pendingFiles = $event" />
    <!-- Progress -->
    <UploadProgressBar v-if="uploading" :percent="progressPct" />

    <!-- Footer -->
    <div class="flex gap-2 justify-end pt-2">
      <button type="button" @click="cancel()" class="btn-ghost" :disabled="uploading">{{ $t('common.actions.cancel') }}</button>
      <button type="button" :disabled="!canUpload" class="btn-primary" @click="submit">
        {{ uploading
          ? $t('media.batchUpload.uploading')
          : $t('media.batchUpload.create', pendingFiles.length, { named: { n: pendingFiles.length } }) }}
      </button>
    </div>
  </div>
</template>

<style scoped src="../form-styles.css" />
<style scoped>
.batch-upload  { display: flex; flex-direction: column; gap: 1rem; }
.album-meta    { display: flex; flex-direction: column; gap: 0.75rem; }
.meta-full     { display: flex; flex-direction: column; gap: 0.25rem; }
.meta-row      { display: grid; grid-template-columns: 1fr 1fr; gap: 0.75rem; }
.meta-field    { display: flex; flex-direction: column; gap: 0.25rem; }

.gallery-toggle { display: flex; align-items: flex-start; gap: 0.5rem; cursor: pointer; }
.gallery-toggle input { width: 0.875rem; height: 0.875rem; margin-top: 0.2rem; accent-color: var(--c-888888); cursor: pointer; }
.gallery-toggle-text { display: block; font-size: var(--fs-sm); color: var(--c-94a3b8); }
.gallery-toggle-hint { display: block; font-size: var(--fs-xs); color: var(--c-64748b); }

.section-divider {
  font-size: var(--fs-xs);
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--c-475569);
  border-top: 1px solid var(--c-252525);
  padding-top: 0.75rem;
}

</style>
