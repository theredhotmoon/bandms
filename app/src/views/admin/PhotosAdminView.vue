<script setup lang="ts">
import { ref, reactive, computed, watch, nextTick } from 'vue'
import { useDirtyGuard } from '@/composables/useDirtyGuard'
import { toast } from 'vue-sonner'
import { useI18n } from 'vue-i18n'
import { useQueryClient } from '@tanstack/vue-query'
import AdminLayout from '@/components/admin/AdminLayout.vue'
import AdminModal from '@/components/admin/AdminModal.vue'
import ConfirmDialog from '@/components/admin/ConfirmDialog.vue'
import BatchPhotoUpload from '@/components/admin/forms/BatchPhotoUpload.vue'
import TagQuickAdd from '@/components/admin/forms/TagQuickAdd.vue'
import TranslatedField from '@/components/admin/forms/TranslatedField.vue'
import { LOCALES, bagFrom, bagHasText, compactBag, emptyBag, type Lang } from '@/locales'
import { pushUnique } from '@/utils/pushUnique'
import AlbumAddPhotos from '@/components/admin/forms/AlbumAddPhotos.vue'
import PhotoMemberTags from '@/components/admin/PhotoMemberTags.vue'
import { useBandMembers } from '@/composables/useBandMembers'
import { useAlbums, useCreateAlbumWithPhotos } from '@/composables/useAlbums'
import { useVenues } from '@/composables/useVenues'
import { useConcerts } from '@/composables/useConcerts'
import { useTags } from '@/composables/useTags'
import { useAuth } from '@/composables/useAuth'
import { addAlbumPhotos, removeAlbumPhoto } from '@/api/albums'
import { setPhotoMembers, togglePhotoEpkFeatured } from '@/api/photos'
import type { UploadProgress } from '@/api/albums'
import type { Album, AlbumPayload, AlbumPhoto, BatchAlbumUploadMeta } from '@/types/album'
import { reportSaveError } from '@/utils/formErrors'
import { useTagLabel } from '@/composables/useTagLabel'

const tagName = useTagLabel()
const { query, update, remove, reorderPhotos, reorder } = useAlbums()
const createAlbumWithPhotos = useCreateAlbumWithPhotos()
const { query: venuesQ } = useVenues()
const { query: concertsQ } = useConcerts()
const { query: tagsQ } = useTags()
const { token } = useAuth()
const { t } = useI18n()
const queryClient = useQueryClient()

// ── Batch upload ──────────────────────────────────────────────
const showBatch = ref(false)
const batchUploading = ref(false)
const batchProgress = ref<UploadProgress | null>(null)

async function handleBatchUpload(
  files: { file: File; caption: string }[],
  meta: BatchAlbumUploadMeta,
) {
  batchUploading.value = true
  batchProgress.value = null
  try {
    const album = await createAlbumWithPhotos({ files, meta }, (p) => {
      batchProgress.value = p
    })
    toast.success(t('media.photos.albumCreated', album.photos.length, { named: { title: album.title, n: album.photos.length } }))
    showBatch.value = false
  } catch (e) {
    reportSaveError(e, t('media.photos.uploadFailed'))
  } finally {
    batchUploading.value = false
    batchProgress.value = null
  }
}

// ── Edit album metadata ───────────────────────────────────────
const showEdit = ref(false)
const editAlbum = ref<Album | null>(null)
const titlePlaceholder = (l: Lang): string => t('media.batchUpload.albumTitlePlaceholder', {}, { locale: l })
const editForm = reactive({
  title: emptyBag(),
  show_in_gallery: true,
  description: '',
  venue_id: '' as string,
  concert_id: '' as string,
  taken_at: '',
  published_at: '',
  tag_ids: [] as number[],
})
const fieldErrors = ref<Record<string, string[]>>({})
const editModal = ref<InstanceType<typeof AdminModal> | null>(null)
const { isDirty: editDirty } = useDirtyGuard(() => editForm, showEdit)

function openEdit(album: Album) {
  editAlbum.value = album
  editForm.title        = bagFrom(album.translations?.title, album.title)
  editForm.show_in_gallery = album.show_in_gallery ?? true
  editForm.description  = album.description ?? ''
  editForm.venue_id     = album.venue?.id != null ? String(album.venue.id) : ''
  editForm.concert_id   = album.concert?.id != null ? String(album.concert.id) : ''
  editForm.taken_at     = album.taken_at ? album.taken_at.slice(0, 16) : ''
  editForm.published_at = album.published_at ? album.published_at.slice(0, 16) : ''
  editForm.tag_ids      = album.tags.map((t) => t.id)
  fieldErrors.value     = {}
  showEdit.value        = true
}

function toggleTag(id: number) {
  const idx = editForm.tag_ids.indexOf(id)
  if (idx === -1) editForm.tag_ids.push(id)
  else editForm.tag_ids.splice(idx, 1)
}

async function saveEdit() {
  if (!editAlbum.value) return
  fieldErrors.value = {}
  const payload: AlbumPayload = {
    // `{}` when blank, so the API's required rule answers with a `title` error.
    title:        bagHasText(editForm.title) ? compactBag(editForm.title) : {},
    show_in_gallery: editForm.show_in_gallery,
    description:  editForm.description || null,
    venue_id:     editForm.venue_id ? parseInt(editForm.venue_id) : null,
    concert_id:   editForm.concert_id ? parseInt(editForm.concert_id) : null,
    taken_at:     editForm.taken_at || null,
    published_at: editForm.published_at || null,
    tag_ids:      editForm.tag_ids,
  }
  try {
    await update.mutateAsync({ id: editAlbum.value.id, payload })
    toast.success(t('media.photos.updated'))
    showEdit.value = false
  } catch (e) {
    reportSaveError(e, t('common.state.somethingWentWrong'), fieldErrors)
  }
}

// ── Gallery order: drag the album list ────────────────────────
// The list as the band is arranging it. Follows the server until a drag
// starts; from then until Save/Discard it is the band's draft.
const albumRows = ref<Album[]>([])
const albumOrderDirty = ref(false)
const draggedAlbumIdx = ref<number | null>(null)

watch(() => query.data.value, (albums) => {
  if (!albumOrderDirty.value) albumRows.value = [...(albums ?? [])]
  else {
    // Keep the draft order, but pick up edits, new albums and deletions.
    const fresh = new Map((albums ?? []).map((a) => [a.id, a]))
    const kept = albumRows.value.filter((a) => fresh.has(a.id)).map((a) => fresh.get(a.id)!)
    const keptIds = new Set(kept.map((a) => a.id))
    albumRows.value = [...(albums ?? []).filter((a) => !keptIds.has(a.id)), ...kept]
  }
}, { immediate: true })

function onAlbumDragStart(idx: number, event: DragEvent) {
  draggedAlbumIdx.value = idx
  // Firefox starts no drag unless dragstart sets some data.
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', String(idx))
  }
}

function onAlbumDragOver(idx: number) {
  const from = draggedAlbumIdx.value
  if (from === null || from === idx) return
  const rows = [...albumRows.value]
  const [moved] = rows.splice(from, 1)
  rows.splice(idx, 0, moved)
  albumRows.value = rows
  draggedAlbumIdx.value = idx
  albumOrderDirty.value = rows.map((a) => a.id).join(',') !== (query.data.value ?? []).map((a) => a.id).join(',')
}

function onAlbumDragEnd() {
  draggedAlbumIdx.value = null
}

/** Arrow keys on the handle: the same move without a mouse. */
async function moveAlbum(idx: number, by: -1 | 1, e: KeyboardEvent) {
  const to = idx + by
  if (to < 0 || to >= albumRows.value.length) return
  draggedAlbumIdx.value = idx
  onAlbumDragOver(to)
  draggedAlbumIdx.value = null
  // The row moved, and the focused button with it: keep focus on it.
  const handle = e.currentTarget as HTMLElement
  await nextTick()
  handle.focus()
}

function discardAlbumOrder() {
  albumOrderDirty.value = false
  albumRows.value = [...(query.data.value ?? [])]
}

async function saveAlbumOrder() {
  try {
    const saved = await reorder.mutateAsync(albumRows.value.map((a) => a.id))
    albumOrderDirty.value = false
    albumRows.value = [...saved]
    toast.success(t('media.photos.albumOrderSaved'))
  } catch (e) {
    reportSaveError(e, t('media.photos.orderFailed'))
  }
}

// ── Manage photos within album ────────────────────────────────
const viewAlbum = ref<Album | null>(null)
const showPhotos = ref(false)
const deletingPhotoId = ref<number | null>(null)
const localPhotos = ref<AlbumPhoto[]>([])
const originalOrder = ref<number[]>([])
const draggedIdx = ref<number | null>(null)
const orderDirty = computed(() =>
  localPhotos.value.map((p) => p.id).join(',') !== originalOrder.value.join(','),
)

/**
 * The grid's own copies of an album's photos. The query cache hands out
 * read-only objects, so editing one in place (a tag change) would be silently
 * refused and the grid would keep showing the old value.
 */
function copyPhotos(photos: readonly AlbumPhoto[]): AlbumPhoto[] {
  return photos.map((p) => ({ ...p, member_ids: p.member_ids ? [...p.member_ids] : p.member_ids }))
}

function openPhotos(album: Album) {
  viewAlbum.value = album
  localPhotos.value = copyPhotos(album.photos)
  originalOrder.value = album.photos.map((p) => p.id)
  showAddPhotos.value = false
  showPhotos.value = true
}

// ── Who is in each photo ──────────────────────────────────────
const { query: membersQuery } = useBandMembers()
const tagMembers = computed(() =>
  (membersQuery.data.value ?? []).map((m) => ({ id: m.id, name: `${m.first_name} ${m.last_name}` })),
)
// Per photo: one shared id let a second photo's save be unlocked by the
// first one finishing, and a click then re-sent a stale set.
const taggingPhotoIds = ref(new Set<number>())

async function setMembers(photo: AlbumPhoto, memberIds: number[]) {
  taggingPhotoIds.value = new Set(taggingPhotoIds.value).add(photo.id)
  try {
    const saved = await setPhotoMembers(token.value!, photo.id, memberIds)
    const local = localPhotos.value.find((p) => p.id === photo.id)
    if (local) local.member_ids = saved
    await queryClient.invalidateQueries({ queryKey: ['albums'] })
  } catch (e) {
    reportSaveError(e, t('media.photos.membersFailed'))
  } finally {
    const next = new Set(taggingPhotoIds.value)
    next.delete(photo.id)
    taggingPhotoIds.value = next
  }
}

// ── Add photos to an existing album ───────────────────────────
const showAddPhotos = ref(false)
const addUploading = ref(false)
const addProgress = ref<UploadProgress | null>(null)

async function handleAddPhotos(files: { file: File; caption: string }[]) {
  if (!viewAlbum.value) return
  const albumId = viewAlbum.value.id
  addUploading.value = true
  addProgress.value = null
  try {
    const album = await addAlbumPhotos(token.value!, albumId, files, (p) => {
      addProgress.value = p
    })
    await queryClient.invalidateQueries({ queryKey: ['albums'] })
    toast.success(t('media.photos.photosAdded', files.length, { named: { n: files.length } }))
    // The grid may have been closed, or switched to another album, while the
    // upload ran — then these photos are not its photos to show.
    if (viewAlbum.value?.id !== albumId) return
    // Append only the new photos, so a drag-reorder that has not been saved
    // yet survives the upload; the server put them after the last one too.
    const known = new Set(originalOrder.value)
    const added = album.photos.filter((p) => !known.has(p.id))
    localPhotos.value = [...localPhotos.value, ...added]
    originalOrder.value = [...originalOrder.value, ...added.map((p) => p.id)]
    viewAlbum.value = album
    showAddPhotos.value = false
  } catch (e) {
    reportSaveError(e, t('media.photos.uploadFailed'))
  } finally {
    addUploading.value = false
  }
}

function onDragStart(idx: number) {
  draggedIdx.value = idx
}

function onDragOver(idx: number) {
  if (draggedIdx.value === null || draggedIdx.value === idx) return
  const items = [...localPhotos.value]
  const [moved] = items.splice(draggedIdx.value, 1)
  items.splice(idx, 0, moved)
  localPhotos.value = items
  draggedIdx.value = idx
}

function onDragEnd() {
  draggedIdx.value = null
}

async function saveOrder() {
  if (!viewAlbum.value) return
  try {
    await reorderPhotos.mutateAsync({
      albumId: viewAlbum.value.id,
      order: localPhotos.value.map((p) => p.id),
    })
    originalOrder.value = localPhotos.value.map((p) => p.id)
    toast.success(t('media.photos.orderSaved'))
  } catch (e) {
    reportSaveError(e, t('media.photos.orderFailed'))
  }
}

async function toggleEpk(photo: AlbumPhoto) {
  try {
    await togglePhotoEpkFeatured(token.value!, photo.id, !photo.epk_featured)
    await queryClient.invalidateQueries({ queryKey: ['albums'] })
    const refreshed = query.data.value?.find((a: Album) => a.id === viewAlbum.value?.id) ?? viewAlbum.value
    viewAlbum.value = refreshed ?? null
    localPhotos.value = refreshed?.photos ? copyPhotos(refreshed.photos) : localPhotos.value
    toast.success(photo.epk_featured ? t('media.photos.removedFromEpk') : t('media.photos.addedToEpk'))
  } catch (e) {
    reportSaveError(e, t('media.photos.epkFailed'))
  }
}

async function deletePhoto(albumId: number, photoId: number) {
  deletingPhotoId.value = photoId
  try {
    await removeAlbumPhoto(token.value!, albumId, photoId)
    await queryClient.invalidateQueries({ queryKey: ['albums'] })
    const refreshed = query.data.value?.find((a: Album) => a.id === albumId) ?? viewAlbum.value
    viewAlbum.value = refreshed
    localPhotos.value = refreshed?.photos ? copyPhotos(refreshed.photos) : localPhotos.value.filter((p) => p.id !== photoId)
    originalOrder.value = localPhotos.value.map((p) => p.id)
    toast.success(t('media.photos.photoRemoved'))
  } catch (e) {
    reportSaveError(e, t('media.photos.photoRemoveFailed'))
  } finally {
    deletingPhotoId.value = null
  }
}

// ── Delete album ──────────────────────────────────────────────
const confirmId = ref<number | null>(null)

async function confirmDelete() {
  if (confirmId.value == null) return
  try {
    await remove.mutateAsync(confirmId.value)
    toast.success(t('media.photos.deleted'))
    confirmId.value = null
  } catch (e) { reportSaveError(e, t('media.photos.deleteFailed')) }
}
</script>

<template>
  <AdminLayout>
    <div class="p-8">
      <div class="flex items-center justify-between mb-6">
        <h1 class="text-lg font-semibold" style="color:var(--c-e2e8f0);">{{ $t('media.photos.title') }}</h1>
        <button @click="showBatch = true" class="btn-add-primary">{{ $t('media.photos.newAlbum') }}</button>
      </div>

      <div class="table-card">
        <div v-if="query.isPending.value" class="py-12 text-center text-sm" style="color:var(--c-475569);">{{ $t('common.state.loading') }}</div>
        <div v-else-if="query.isError.value" class="py-12 text-center text-sm" style="color:var(--c-f87171);">{{ $t('media.photos.loadFailed') }}</div>
        <div v-else-if="!query.data.value?.length" class="py-12 text-center text-sm" style="color:var(--c-475569);">{{ $t('media.photos.empty') }}</div>
        <table v-else class="w-full">
          <thead>
            <tr style="border-bottom:1px solid var(--c-222222);">
              <th class="th" style="width:1.5rem;"></th>
              <th class="th" style="width:60px;"></th>
              <th class="th">{{ $t('media.photos.columns.album') }}</th>
              <th class="th">{{ $t('media.photos.columns.concertVenue') }}</th>
              <th class="th">{{ $t('media.photos.columns.tags') }}</th>
              <th class="th">{{ $t('media.photos.columns.photos') }}</th>
              <th class="th">{{ $t('media.photos.columns.published') }}</th>
              <th class="th text-right">{{ $t('media.photos.columns.actions') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="(album, idx) in albumRows"
              :key="album.id"
              class="table-row"
              :class="{ 'album-dragging': draggedAlbumIdx === idx }"
              data-testid="album-row"
              @dragover.prevent="onAlbumDragOver(idx)"
            >
              <td class="td handle-cell">
                <!-- A span, not a <button>: Firefox never starts a drag from a button. -->
                <span
                  role="button"
                  tabindex="0"
                  class="album-drag-handle"
                  draggable="true"
                  data-testid="album-drag-handle"
                  :aria-label="$t('media.photos.dragAlbumHandle', { title: album.title })"
                  :title="$t('media.photos.dragAlbumHandle', { title: album.title })"
                  @dragstart="onAlbumDragStart(idx, $event)"
                  @dragend="onAlbumDragEnd"
                  @keydown.up.prevent="moveAlbum(idx, -1, $event)"
                  @keydown.down.prevent="moveAlbum(idx, 1, $event)"
                >⠿</span>
              </td>
              <td class="td">
                <div class="cover-cell">
                  <img v-if="album.cover_url" :src="album.cover_url" class="cover-thumb" :alt="album.title" />
                  <div v-else class="cover-empty">📷</div>
                </div>
              </td>
              <td class="td" style="max-width:14rem;">
                <div class="font-medium truncate" style="color:var(--c-e2e8f0);">{{ album.title }}</div>
                <div v-if="album.taken_at" class="text-xs" style="color:var(--c-475569);">{{ album.taken_at.slice(0,10) }}</div>
              </td>
              <td class="td text-sm" style="color:var(--c-94a3b8);">
                <span v-if="album.concert">{{ album.concert.date }}</span>
                <span v-else-if="album.venue">{{ album.venue.name }}</span>
                <span v-else>—</span>
              </td>
              <td class="td">
                <span v-if="album.tags?.length" class="flex flex-wrap gap-1">
                  <span v-for="t in album.tags" :key="t.id" class="pill">{{ tagName(t) }}</span>
                </span>
                <span v-else style="color:var(--c-475569);">—</span>
              </td>
              <td class="td text-sm" style="color:var(--c-94a3b8);">
                <button class="photo-count-btn" @click="openPhotos(album)">
                  {{ $t('media.photos.photoCount', album.photo_count, { named: { n: album.photo_count } }) }}
                </button>
              </td>
              <td class="td text-xs" :style="album.published_at ? 'color:var(--c-34d399);' : 'color:var(--c-475569);'">
                {{ album.published_at ? album.published_at.slice(0,10) : $t('media.photos.draft') }}
                <div v-if="!album.show_in_gallery" class="not-in-gallery" data-testid="album-not-in-gallery">{{ $t('media.photos.notInGallery') }}</div>
              </td>
              <td class="td text-right">
                <button @click="openEdit(album)" class="btn-edit">{{ $t('common.actions.edit') }}</button>
                <button @click="confirmId = album.id" class="btn-delete">{{ $t('common.actions.delete') }}</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-if="albumOrderDirty" class="reorder-bar" data-testid="album-order-bar">
        <span class="reorder-hint">{{ $t('media.photos.dragAlbumsToReorder') }}</span>
        <span class="flex gap-2">
          <button type="button" class="btn-ghost" :disabled="reorder.isPending.value" @click="discardAlbumOrder">{{ $t('media.photos.discardAlbumOrder') }}</button>
          <button type="button" class="btn-primary" :disabled="reorder.isPending.value" data-testid="album-order-save" @click="saveAlbumOrder">
            {{ reorder.isPending.value ? $t('common.actions.saving') : $t('media.photos.saveAlbumOrder') }}
          </button>
        </span>
      </div>
      <div v-else-if="albumRows.length > 1" class="reorder-hint-idle">{{ $t('media.photos.dragAlbumsToReorder') }}</div>
    </div>

    <!-- Batch upload / new album modal -->
    <AdminModal :open="showBatch" :title="$t('media.photos.modalNew')" max-width="64rem" @close="showBatch = false">
      <BatchPhotoUpload
        :venues="venuesQ.data.value ?? []"
        :concerts="concertsQ.data.value ?? []"
        :tags="tagsQ.data.value ?? []"
        :uploading="batchUploading"
        :progress="batchProgress"
        @upload="handleBatchUpload"
        @cancel="showBatch = false"
      />
    </AdminModal>

    <!-- Edit album metadata modal -->
    <AdminModal ref="editModal" :open="showEdit" :dirty="editDirty" :title="$t('media.photos.modalEdit')" max-width="42rem" @close="showEdit = false">
      <form @submit.prevent="saveEdit" class="flex flex-col gap-4">
        <div>
          <label class="field-label">{{ $t('media.photos.albumTitle') }} <span style="color:var(--c-f87171);">*</span></label>
          <TranslatedField
            v-model="editForm.title"
            kind="input"
            field-key="album.title"
            :label="$t('media.photos.albumTitle')"
            :placeholders="Object.fromEntries(LOCALES.map(l => [l, titlePlaceholder(l)]))"
            :errors="Object.fromEntries(LOCALES.map(l => [l, fieldErrors[`title.${l}`]?.[0]]))"
            :maxlength="255"
            required
          />
          <p v-if="fieldErrors.title" class="field-error">{{ fieldErrors.title[0] }}</p>
        </div>
        <label class="gallery-toggle">
          <input v-model="editForm.show_in_gallery" type="checkbox" data-testid="album-show-in-gallery" />
          <span>
            <span class="gallery-toggle-text">{{ $t('media.photos.showInGallery') }}</span>
            <span class="gallery-toggle-hint">{{ $t('media.photos.showInGalleryHint') }}</span>
          </span>
        </label>
        <div>
          <label class="field-label">{{ $t('media.photos.description') }}</label>
          <textarea v-model="editForm.description" class="field-input" rows="2" />
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="field-label">{{ $t('media.photos.concert') }}</label>
            <select v-model="editForm.concert_id" class="field-input">
              <option value="">{{ $t('media.photos.none') }}</option>
              <option v-for="c in concertsQ.data.value" :key="c.id" :value="String(c.id)">
                {{ c.date }} — {{ c.venue?.name }}
              </option>
            </select>
          </div>
          <div>
            <label class="field-label">{{ $t('media.photos.venue') }}</label>
            <select v-model="editForm.venue_id" class="field-input">
              <option value="">{{ $t('media.photos.none') }}</option>
              <option v-for="v in venuesQ.data.value" :key="v.id" :value="String(v.id)">{{ v.name }}</option>
            </select>
          </div>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="field-label">{{ $t('media.photos.takenAt') }}</label>
            <input v-model="editForm.taken_at" type="datetime-local" class="field-input" />
          </div>
          <div>
            <label class="field-label">{{ $t('media.photos.publishAt') }}</label>
            <input v-model="editForm.published_at" type="datetime-local" class="field-input" />
          </div>
        </div>
        <div>
          <div class="field-label-row">
            <label class="field-label">{{ $t('media.photos.tags') }}</label>
            <TagQuickAdd @created="pushUnique(editForm.tag_ids, $event.id)" />
          </div>
          <div class="checkbox-list">
            <label v-for="t in tagsQ.data.value" :key="t.id" class="checkbox-item">
              <input type="checkbox" :checked="editForm.tag_ids.includes(t.id)" @change="toggleTag(t.id)" />
              <span>{{ tagName(t) }}</span>
            </label>
          </div>
        </div>
        <div class="flex gap-2 justify-end pt-1">
          <button type="button" @click="editModal?.requestClose()" class="btn-ghost">{{ $t('common.actions.cancel') }}</button>
          <button type="submit" :disabled="update.isPending.value" class="btn-primary">
            {{ update.isPending.value ? $t('common.actions.saving') : $t('common.actions.save') }}
          </button>
        </div>
      </form>
    </AdminModal>

    <!-- Photo grid modal -->
    <AdminModal :open="showPhotos" :title="viewAlbum?.title ?? $t('media.photos.photos')" max-width="64rem" @close="showPhotos = false">
      <div v-if="viewAlbum">
        <AlbumAddPhotos
          v-if="showAddPhotos"
          :uploading="addUploading"
          :progress="addProgress"
          @upload="handleAddPhotos"
          @cancel="showAddPhotos = false"
        />
        <div v-else class="flex justify-end mb-3">
          <!-- One upload at a time: a second album's upload would share addUploading. -->
          <button type="button" class="btn-add-primary" :disabled="addUploading" @click="showAddPhotos = true">{{ $t('media.photos.addPhotos') }}</button>
        </div>
        <div class="photos-grid">
          <div
            v-for="(photo, idx) in localPhotos"
            :key="photo.id"
            class="photo-item"
            :class="{ 'photo-dragging': draggedIdx === idx }"
            draggable="true"
            @dragstart="onDragStart(idx)"
            @dragover.prevent="onDragOver(idx)"
            @dragend="onDragEnd"
          >
            <div class="drag-handle">⠿</div>
            <img v-if="photo.image_url" :src="photo.image_url" class="photo-img" :alt="photo.caption ?? ''" />
            <div v-else class="photo-placeholder">—</div>
            <div class="photo-footer">
              <span class="photo-caption">{{ photo.caption || '—' }}</span>
              <PhotoMemberTags
                :member-ids="photo.member_ids ?? []"
                :members="tagMembers"
                :saving="taggingPhotoIds.has(photo.id)"
                @change="setMembers(photo, $event)"
              />
              <button
                class="photo-epk"
                :class="{ 'photo-epk--on': photo.epk_featured }"
                :title="photo.epk_featured ? $t('media.photos.removeFromEpk') : $t('media.photos.addToEpk')"
                @click.stop="toggleEpk(photo)"
              >★</button>
              <button
                class="photo-remove"
                :disabled="deletingPhotoId === photo.id"
                @click="deletePhoto(viewAlbum!.id, photo.id)"
              >✕</button>
            </div>
          </div>
          <div v-if="!localPhotos.length" class="py-8 text-center text-sm" style="color:var(--c-475569);">{{ $t('media.photos.noPhotos') }}</div>
        </div>
        <div v-if="orderDirty" class="reorder-bar">
          <span class="reorder-hint">{{ $t('media.photos.dragToReorder') }}</span>
          <button @click="saveOrder" :disabled="reorderPhotos.isPending.value" class="btn-primary">
            {{ reorderPhotos.isPending.value ? $t('common.actions.saving') : $t('media.photos.saveOrder') }}
          </button>
        </div>
        <div v-else-if="localPhotos.length" class="reorder-hint-idle">{{ $t('media.photos.dragToReorder') }}</div>
      </div>
    </AdminModal>

    <ConfirmDialog :open="confirmId !== null" :loading="remove.isPending.value" @confirm="confirmDelete" @cancel="confirmId = null" />
  </AdminLayout>
</template>

<style scoped src="./admin-table.css" />
<style scoped src="../../components/admin/form-styles.css" />
<style scoped>
.pill { font-size:var(--fs-2xs); padding:0.1rem 0.4rem; border-radius:9999px; background:var(--c-0f2a1e); color:var(--c-34d399); white-space:nowrap; }

.cover-cell { width:52px; height:40px; }
.handle-cell { padding-right:0; }
.album-drag-handle {
  display:inline-block; background:transparent; border:none; padding:0.15rem 0.2rem; border-radius:0.25rem;
  font-size:var(--fs-base); color:var(--c-475569); cursor:grab; line-height:1; user-select:none;
}
.album-drag-handle:hover { color:var(--c-c0c0c0); }
.album-drag-handle:active { cursor:grabbing; }
.album-dragging { opacity:0.4; }
.not-in-gallery { margin-top:0.2rem; color:var(--c-fbbf24); }
.gallery-toggle { display:flex; align-items:flex-start; gap:0.5rem; cursor:pointer; }
.gallery-toggle input { width:0.875rem; height:0.875rem; margin-top:0.2rem; accent-color:var(--c-888888); cursor:pointer; }
.gallery-toggle-text { display:block; font-size:var(--fs-sm); color:var(--c-94a3b8); }
.gallery-toggle-hint { display:block; font-size:var(--fs-xs); color:var(--c-64748b); }
.cover-thumb { width:52px; height:40px; object-fit:cover; border-radius:0.375rem; border:1px solid var(--c-333333); }
.cover-empty { width:52px; height:40px; display:flex; align-items:center; justify-content:center; font-size:var(--fs-lg); color:var(--c-333333); } /* contrast-ignore: holds an emoji, which ignores color */

.photo-count-btn {
  color: var(--c-c0c0c0); background: transparent; border: none;
  cursor: pointer; font-size: var(--fs-sm); padding: 0;
  text-decoration: underline; text-underline-offset: 2px;
}
.photo-count-btn:hover { color: var(--c-d0d0d0); }

.photos-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
  gap: 0.65rem;
  max-height: 62vh;
  overflow-y: auto;
  padding: 2px;
}
.photo-item {
  background:var(--c-0e0c2a); border:1px solid var(--c-333333); border-radius:var(--radius-card);
  overflow:hidden; cursor:grab; position:relative;
  transition: opacity 0.15s, box-shadow 0.15s;
}
.photo-item:active { cursor: grabbing; }
.photo-dragging { opacity: 0.4; box-shadow: 0 0 0 2px var(--c-c0c0c0); }
.drag-handle {
  position:absolute; top:4px; left:6px; font-size:var(--fs-base);
  color:var(--c-475569); pointer-events:none; line-height:1;
}
.photo-img { width:100%; aspect-ratio:4/3; object-fit:cover; display:block; }
.photo-placeholder { width:100%; aspect-ratio:4/3; background:var(--c-1a1740); display:flex; align-items:center; justify-content:center; color:var(--c-475569); }
.photo-footer { display:flex; align-items:center; justify-content:space-between; padding:0.3rem 0.5rem; gap:0.4rem; }
.photo-caption { font-size:var(--fs-2xs); color:var(--c-94a3b8); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; flex:1; }
.photo-epk {
  background:transparent; border:none; color:var(--c-334155);
  cursor:pointer; font-size:var(--fs-sm); padding:2px 4px;
  border-radius:0.25rem; transition:color 0.1s, background 0.1s;
  flex-shrink:0; line-height:1;
}
.photo-epk:hover { color:var(--c-fbbf24); }
.photo-epk--on { color:var(--c-fbbf24); }
.photo-remove {
  background:transparent; border:none; color:var(--c-475569);
  cursor:pointer; font-size:var(--fs-xs); padding:2px 4px;
  border-radius:0.25rem; transition:color 0.1s, background 0.1s;
  flex-shrink:0;
}
.photo-remove:hover:not(:disabled) { color:var(--c-f87171); background:var(--c-3d1515); }
.photo-remove:disabled { opacity:0.4; cursor:default; }
.reorder-bar {
  display:flex; align-items:center; justify-content:space-between;
  margin-top:0.75rem; padding-top:0.75rem; border-top:1px solid var(--c-333333);
}
.reorder-hint { font-size:var(--fs-xs); color:var(--c-475569); }
.reorder-hint-idle { margin-top:0.6rem; font-size:var(--fs-xs); color:var(--c-475569); text-align:center; }
</style>
