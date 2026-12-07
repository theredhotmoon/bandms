<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ref, computed, watch, reactive } from 'vue'
import { useQueryClient } from '@tanstack/vue-query'
import { toast } from 'vue-sonner'
import AdminLayout from '@/components/admin/AdminLayout.vue'
import AdminModal from '@/components/admin/AdminModal.vue'
import ConfirmDialog from '@/components/admin/ConfirmDialog.vue'
import TableToolbar from '@/components/admin/TableToolbar.vue'
import SortHeader from '@/components/admin/SortHeader.vue'
import Pagination from '@/components/admin/Pagination.vue'
import ShopItemForm from '@/components/admin/forms/ShopItemForm.vue'
import ShippingCountriesModal from '@/components/admin/ShippingCountriesModal.vue'
import { useShop } from '@/composables/useShop'
import { useShopItem } from '@/composables/useShopItem'
import { useShopCategories } from '@/composables/useShopCategories'
import { useTableControls } from '@/composables/useTableControls'
import { useTags } from '@/composables/useTags'
import { useReleases } from '@/composables/useReleases'
import { useConcerts } from '@/composables/useConcerts'
import { usePosts } from '@/composables/usePosts'
import { useAlbums } from '@/composables/useAlbums'
import { useAuth } from '@/composables/useAuth'
import { reportSaveError } from '@/utils/formErrors'
import { uploadShopPhoto, deleteShopPhoto, reorderShopPhotos } from '@/api/shop'
import type { ShopItemPayload, ShopItemPhoto, ShopItemSummary, ShopCategory } from '@/types/shop'
import type { PostFilters } from '@/api/posts'

const { t } = useI18n()

const CURRENCY_PLACEHOLDER = 'USD' // i18n-ignore: ISO 4217 code

const { token } = useAuth()
const qc = useQueryClient()

const { query, currenciesQuery, create, update, remove, saveCurrencies } = useShop()
const categoriesQ = useShopCategories()
const tagsQ       = useTags()
const releasesQ   = useReleases()
const concertsQ   = useConcerts()
const postsQ      = usePosts(ref<PostFilters>({}))
const { query: albumsQ } = useAlbums()

const currencies = computed(() => currenciesQuery.data.value ?? [])
const categories = computed(() => categoriesQ.query.data.value ?? [])
const tags       = computed(() => tagsQ.query.data.value ?? [])
const releases   = computed(() => releasesQ.query.data.value ?? [])
const concerts   = computed(() => concertsQ.query.data.value ?? [])
const posts      = computed(() => postsQ.query.data.value?.data ?? [])

// ── Table ──────────────────────────────────────────────────────
const tc = useTableControls<ShopItemSummary>({
  data: computed(() => query.data.value ?? []),
  searchFn: (item, q) =>
    item.name.toLowerCase().includes(q) || item.type.toLowerCase().includes(q),
  defaultSort: 'sort_order',
  defaultDir: 'asc',
})

// ── Modal state ────────────────────────────────────────────────
const showModal   = ref(false)
const isCreating  = ref(false)
const editingId   = ref<number | null>(null)
const fieldErrors = ref<Record<string, string[]>>({})
const confirmId   = ref<number | null>(null)

const fullItem  = useShopItem(editingId)

/**
 * The type badge's inline style. Extracted because a CSS declaration list is
 * not copy but reads as one to the string lint, and the usual marker cannot go
 * inside a tag's attribute list without breaking the tag.
 */
function typeBadgeStyle(type: string): string {
  const c = TYPE_COLOURS[type] ?? 'var(--c-888888)'
  return `background:color-mix(in srgb, ${c} 13%, transparent); color:${c}; border-color:color-mix(in srgb, ${c} 27%, transparent);` // i18n-ignore: CSS
}
const modalTitle = computed(() =>
  isCreating.value ? t('more.shop.modalNew') : (fullItem.data.value?.name ?? t('more.shop.modalEdit')),
)

function openCreate() {
  isCreating.value  = true
  editingId.value   = null
  fieldErrors.value = {}
  localPhotos.value = []
  showModal.value   = true
}

function openEdit(item: ShopItemSummary) {
  isCreating.value  = false
  editingId.value   = item.id
  fieldErrors.value = {}
  showModal.value   = true
}

function closeModal() {
  showModal.value  = false
  editingId.value  = null
  localPhotos.value = []
}

// ── Form submit ────────────────────────────────────────────────
async function handleSubmit(payload: ShopItemPayload) {
  fieldErrors.value = {}
  try {
    if (isCreating.value) {
      await create.mutateAsync(payload)
      toast.success(t('more.shop.created'))
    } else {
      await update.mutateAsync({ id: editingId.value!, payload })
      toast.success(t('more.shop.updated'))
    }
    closeModal()
  } catch (e) {
    reportSaveError(e, t('common.state.somethingWentWrong'), fieldErrors)
  }
}

async function confirmDelete() {
  if (confirmId.value == null) return
  try {
    await remove.mutateAsync(confirmId.value)
    toast.success(t('more.shop.deleted'))
    confirmId.value = null
  } catch (e) {
    reportSaveError(e, t('common.state.deleteFailed'))
  }
}

// ── Photos ─────────────────────────────────────────────────────
const localPhotos   = ref<ShopItemPhoto[]>([])
const originalOrder = ref<number[]>([])
const draggedIdx    = ref<number | null>(null)
const orderDirty    = computed(
  () => localPhotos.value.map((p) => p.id).join(',') !== originalOrder.value.join(','),
)
const photoInput    = ref<HTMLInputElement | null>(null)
const photoUploading = ref(false)

watch(
  () => fullItem.data.value?.photos,
  (photos) => {
    if (photos) {
      localPhotos.value   = [...photos]
      originalOrder.value = photos.map((p: ShopItemPhoto) => p.id)
    }
  },
  { immediate: true },
)

function onPhotoDragStart(idx: number) { draggedIdx.value = idx }
function onPhotoDragOver(idx: number) {
  if (draggedIdx.value === null || draggedIdx.value === idx) return
  const items = [...localPhotos.value]
  const [moved] = items.splice(draggedIdx.value, 1)
  items.splice(idx, 0, moved)
  localPhotos.value = items
  draggedIdx.value  = idx
}
function onPhotoDragEnd() { draggedIdx.value = null }

async function savePhotoOrder() {
  if (!editingId.value) return
  try {
    await reorderShopPhotos(token.value!, editingId.value, localPhotos.value.map((p) => p.id))
    originalOrder.value = localPhotos.value.map((p) => p.id)
    toast.success(t('more.shop.orderSaved'))
  } catch (e) {
    reportSaveError(e, t('more.shop.orderFailed'))
  }
}

async function onPhotoFileChange(e: Event) {
  const files = (e.target as HTMLInputElement).files
  if (!files || !editingId.value) return
  photoUploading.value = true
  try {
    for (const file of Array.from(files)) {
      const photo = await uploadShopPhoto(token.value!, editingId.value, file)
      localPhotos.value.push(photo)
      originalOrder.value = localPhotos.value.map((p) => p.id)
    }
    await qc.invalidateQueries({ queryKey: ['shop-item', editingId] })
    toast.success(t('more.shop.photosUploaded', files.length, { named: { n: files.length } }))
  } catch (e) {
    reportSaveError(e, t('more.shop.uploadFailed'))
  } finally {
    photoUploading.value = false
    if (photoInput.value) photoInput.value.value = ''
  }
}

async function deletePhoto(photoId: number) {
  if (!editingId.value) return
  try {
    await deleteShopPhoto(token.value!, editingId.value, photoId)
    localPhotos.value   = localPhotos.value.filter((p) => p.id !== photoId)
    originalOrder.value = localPhotos.value.map((p) => p.id)
    await qc.invalidateQueries({ queryKey: ['shop-item', editingId] })
  } catch (e) {
    reportSaveError(e, t('more.shop.photoDeleteFailed'))
  }
}

// ── Categories modal ───────────────────────────────────────────
const showCategoriesModal   = ref(false)
const editingCategory       = ref<ShopCategory | null>(null)
const categoryForm          = reactive({ name: '', description: '', sort_order: '0' })
const categoryFieldErrors   = ref<Record<string, string[]>>({})

function openNewCategory() {
  editingCategory.value     = null
  categoryForm.name         = ''
  categoryForm.description  = ''
  categoryForm.sort_order   = '0'
  categoryFieldErrors.value = {}
}

function openEditCategory(cat: ShopCategory) {
  editingCategory.value     = cat
  categoryForm.name         = cat.name
  categoryForm.description  = cat.description ?? ''
  categoryForm.sort_order   = String(cat.sort_order)
  categoryFieldErrors.value = {}
}

async function saveCategory() {
  categoryFieldErrors.value = {}
  const payload = {
    name:        categoryForm.name,
    description: categoryForm.description || null,
    sort_order:  Number(categoryForm.sort_order) || 0,
  }
  try {
    if (editingCategory.value) {
      await categoriesQ.update.mutateAsync({ id: editingCategory.value.id, payload })
      toast.success(t('more.shop.categoryUpdated'))
    } else {
      await categoriesQ.create.mutateAsync(payload)
      toast.success(t('more.shop.categoryCreated'))
    }
    openNewCategory()
  } catch (e) {
    reportSaveError(e, t('common.state.somethingWentWrong'), categoryFieldErrors)
  }
}

async function deleteCategory(id: number) {
  try {
    await categoriesQ.remove.mutateAsync(id)
    toast.success(t('more.shop.categoryDeleted'))
    if (editingCategory.value?.id === id) openNewCategory()
  } catch (e) {
    reportSaveError(e, t('common.state.deleteFailed'))
  }
}

// ── Shipping countries modal ───────────────────────────────────
const showShippingModal = ref(false)

// ── Currency settings modal ────────────────────────────────────
const showCurrencyModal  = ref(false)
const currencyInput      = ref('')
const currencyList       = ref<string[]>([])

function openCurrencyModal() {
  currencyList.value  = [...(currenciesQuery.data.value ?? [])]
  currencyInput.value = ''
  showCurrencyModal.value = true
}

function addCurrency() {
  const c = currencyInput.value.trim().toUpperCase()
  if (!c || c.length !== 3 || currencyList.value.includes(c)) return
  currencyList.value.push(c)
  currencyInput.value = ''
}

function removeCurrency(c: string) {
  currencyList.value = currencyList.value.filter((x) => x !== c)
}

async function saveCurrencySettings() {
  try {
    await saveCurrencies.mutateAsync(currencyList.value)
    toast.success(t('more.shop.currenciesSaved'))
    showCurrencyModal.value = false
  } catch (e) {
    reportSaveError(e, t('more.shop.currenciesFailed'))
  }
}

// ── Type badge colours ─────────────────────────────────────────
const TYPE_COLOURS: Record<string, string> = {
  record:    'var(--c-64748b)',
  apparel:   'var(--c-0891b2)',
  accessory: 'var(--c-059669)',
  ticket:    'var(--c-b45309)',
  bundle:    'var(--c-7c3aed)',
  other:     'var(--c-888888)',
}
</script>

<template>
  <AdminLayout>
    <div class="p-8">
      <div class="flex items-center justify-between mb-6">
        <h1 class="text-lg font-semibold" style="color:var(--c-e2e8f0);">{{ $t('more.shop.title') }}</h1>
        <div class="flex gap-2">
          <button @click="showCategoriesModal = true; openNewCategory()" class="btn-currencies">{{ $t('more.shop.categories') }}</button>
          <button @click="openCurrencyModal" class="btn-currencies">{{ $t('more.shop.currencies') }}</button>
          <button @click="showShippingModal = true" class="btn-currencies" data-testid="shop-shipping">{{ $t('more.shop.shipping') }}</button>
          <button @click="openCreate" class="btn-add-primary">{{ $t('more.shop.addItem') }}</button>
        </div>
      </div>

      <div class="table-card">
        <div v-if="query.isPending.value" class="py-12 text-center text-sm" style="color:var(--c-475569);">{{ $t('common.state.loading') }}</div>
        <div v-else-if="query.isError.value" class="py-12 text-center text-sm" style="color:var(--c-f87171);">{{ $t('more.shop.loadFailed') }}</div>
        <template v-else>
          <TableToolbar v-model:search="tc.search.value" :total="tc.rawTotal.value" :showing="tc.total.value" />

          <div v-if="!tc.paginated.value.length" class="py-12 text-center text-sm" style="color:var(--c-475569);">
            <span v-if="!(query.data.value?.length)">{{ $t('more.shop.empty') }}</span>
            <span v-else>{{ $t('more.shop.noMatch') }}</span>
          </div>
          <table v-else class="w-full">
            <thead>
              <tr style="border-bottom:1px solid var(--c-222222);">
                <th class="th" style="width:3rem;">{{ $t('more.shop.cols.photo') }}</th>
                <SortHeader :label="$t('more.shop.cols.name')" sort-key="name" :current="tc.sortKey.value" :dir="tc.sortDir.value" @sort="tc.toggleSort" />
                <SortHeader :label="$t('more.shop.cols.type')" sort-key="type" :current="tc.sortKey.value" :dir="tc.sortDir.value" width="6rem" @sort="tc.toggleSort" />
                <th class="th" style="width:10rem;">{{ $t('more.shop.cols.price') }}</th>
                <th class="th" style="width:6rem;">{{ $t('more.shop.cols.status') }}</th>
                <SortHeader :label="$t('more.shop.cols.stock')" sort-key="stock_quantity" :current="tc.sortKey.value" :dir="tc.sortDir.value" width="5rem" @sort="tc.toggleSort" />
                <th class="th" style="width:12rem;">{{ $t('more.shop.cols.categories') }}</th>
                <th class="th text-right">{{ $t('more.shop.cols.actions') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in tc.paginated.value" :key="item.id" class="table-row">
                <td class="td">
                  <img v-if="item.cover_photo" :src="item.cover_photo" :alt="item.name" class="cover-thumb" />
                  <div v-else class="cover-placeholder">🛍</div>
                </td>
                <td class="td font-medium" style="color:var(--c-e2e8f0);">{{ item.name }}</td>
                <td class="td">
                  <span class="type-badge"
                    :style="typeBadgeStyle(item.type)">
                    {{ $t(`more.shop.types.${item.type}`) }}
                  </span>
                </td>
                <td class="td" style="color:var(--c-64748b);">
                  <span v-for="p in item.prices" :key="p.currency" class="price-chip">
                    {{ p.currency }} {{ Number(p.amount).toFixed(2) }}
                  </span>
                  <span v-if="!item.prices.length" style="color:var(--c-334155);">—</span>
                </td>
                <td class="td">
                  <span v-if="item.is_presale" class="status-badge status-presale">{{ $t('more.shop.status.preSale') }}</span>
                  <span v-else-if="item.is_available" class="status-badge status-available">{{ $t('more.shop.status.available') }}</span>
                  <span v-else class="status-badge status-unavailable">{{ $t('more.shop.status.hidden') }}</span>
                </td>
                <td class="td" style="color:var(--c-64748b);">
                  {{ item.stock_quantity !== null ? item.stock_quantity : '∞' }}
                </td>
                <td class="td">
                  <span v-if="!item.categories?.length" style="color:var(--c-334155);">—</span>
                  <span v-for="cat in item.categories ?? []" :key="cat.id" class="cat-chip">{{ cat.name }}</span>
                </td>
                <td class="td text-right">
                  <button @click="openEdit(item)" class="btn-edit">{{ $t('common.actions.edit') }}</button>
                  <button @click="confirmId = item.id" class="btn-delete">{{ $t('common.actions.delete') }}</button>
                </td>
              </tr>
            </tbody>
          </table>

          <Pagination
            v-if="tc.totalPages.value > 1"
            :page="tc.page.value"
            :total-pages="tc.totalPages.value"
            :total="tc.total.value"
            :per-page="tc.perPage"
            :from="tc.from.value"
            :to="tc.to.value"
            @update:page="tc.page.value = $event"
          />
        </template>
      </div>
    </div>

    <!-- ── Item modal ──────────────────────────────────────────── -->
    <AdminModal :open="showModal" :title="modalTitle" max-width="52rem" @close="closeModal">
      <div v-if="!isCreating && fullItem.isPending.value" class="py-8 text-center text-sm" style="color:var(--c-475569);">
        {{ $t('more.shop.loadingItem') }}
      </div>
      <template v-else>
        <ShopItemForm
          :initial="isCreating ? null : (fullItem.data.value ?? null)"
          :item-id="editingId"
          :currencies="currencies"
          :categories="categories"
          :albums="albumsQ.data.value ?? []"
          :tags="tags"
          :releases="releases"
          :concerts="concerts"
          :posts="posts"
          :loading="create.isPending.value || update.isPending.value"
          :errors="fieldErrors"
          @submit="handleSubmit"
          @cancel="closeModal"
        />

        <!-- Photos — edit only -->
        <template v-if="!isCreating && fullItem.data.value">
          <div class="photos-divider">{{ $t('more.shop.photos.title') }}</div>

          <div v-if="localPhotos.length" class="rp-grid">
            <div
              v-for="(photo, i) in localPhotos"
              :key="photo.id"
              class="rp-card"
              :class="{ 'rp-dragging': draggedIdx === i }"
              draggable="true"
              @dragstart="onPhotoDragStart(i)"
              @dragover.prevent="onPhotoDragOver(i)"
              @dragend="onPhotoDragEnd"
            >
              <img :src="photo.url" :alt="photo.alt_text ?? ''" class="rp-thumb" />
              <button type="button" class="rp-del" @click.stop="deletePhoto(photo.id)" :title="$t('common.actions.delete')">✕</button>
            </div>
          </div>
          <p v-else class="rp-empty">{{ $t('more.shop.photos.empty') }}</p>

          <div v-if="orderDirty" class="rp-order-row">
            <button type="button" class="rp-btn-save" @click="savePhotoOrder">{{ $t('more.shop.photos.saveOrder') }}</button>
          </div>

          <div class="rp-add">
            <div class="rp-add-title">{{ $t('more.shop.photos.add') }}</div>
            <div class="rp-upload-row">
              <input ref="photoInput" type="file" accept="image/*" multiple class="hidden" @change="onPhotoFileChange" />
              <button
                type="button"
                :disabled="photoUploading"
                class="rp-btn-upload"
                @click="photoInput?.click()"
              >
                {{ photoUploading ? $t('more.shop.photos.uploading') : $t('more.shop.photos.choose') }}
              </button>
            </div>
          </div>
        </template>
      </template>
    </AdminModal>

    <!-- ── Categories modal ─────────────────────────────────────── -->
    <AdminModal :open="showCategoriesModal" :title="$t('more.shop.cats.modalTitle')" max-width="36rem" @close="showCategoriesModal = false">
      <div class="cat-modal">
        <div class="cat-list">
          <div v-if="!categories.length" class="cat-empty">{{ $t('more.shop.cats.empty') }}</div>
          <div
            v-for="cat in categories"
            :key="cat.id"
            class="cat-row"
            :class="{ 'cat-row--active': editingCategory?.id === cat.id }"
            @click="openEditCategory(cat)"
          >
            <span class="cat-name">{{ cat.name }}</span>
            <span v-if="cat.description" class="cat-desc">{{ cat.description }}</span>
            <button type="button" class="cat-del" @click.stop="deleteCategory(cat.id)" :title="$t('common.actions.delete')">✕</button>
          </div>
        </div>

        <div class="cat-form-title">{{ editingCategory ? $t('more.shop.cats.editTitle') : $t('more.shop.cats.newTitle') }}</div>

        <div class="field">
          <label class="field-label">{{ $t('more.shop.cats.name') }}</label>
          <input
            v-model="categoryForm.name"
            type="text"
            class="field-input"
            :class="{ 'field-input--error': categoryFieldErrors.name }"
            :placeholder="$t('more.shop.cats.namePlaceholder')"
            @keydown.enter.prevent="saveCategory"
          />
          <span v-if="categoryFieldErrors.name?.[0]" class="field-error">{{ categoryFieldErrors.name[0] }}</span>
        </div>

        <div class="field">
          <label class="field-label">{{ $t('more.shop.cats.description') }}</label>
          <input v-model="categoryForm.description" type="text" class="field-input" :placeholder="$t('more.shop.optional')" />
        </div>

        <div class="field" style="max-width:8rem;">
          <label class="field-label">{{ $t('more.shop.cats.sortOrder') }}</label>
          <input v-model="categoryForm.sort_order" type="number" min="0" step="1" class="field-input" />
        </div>

        <div class="cat-actions">
          <button v-if="editingCategory" type="button" @click="openNewCategory" class="btn-cancel-sm">{{ $t('more.shop.cats.startNew') }}</button>
          <button
            type="button"
            :disabled="categoriesQ.create.isPending.value || categoriesQ.update.isPending.value"
            @click="saveCategory"
            class="btn-save-sm"
          >
            {{ (categoriesQ.create.isPending.value || categoriesQ.update.isPending.value) ? $t('common.actions.saving') : (editingCategory ? $t('more.shop.cats.saveChanges') : $t('common.actions.create')) }}
          </button>
        </div>
      </div>
    </AdminModal>

    <!-- ── Currency settings modal ─────────────────────────────── -->
    <AdminModal :open="showCurrencyModal" :title="$t('more.shop.currency.modalTitle')" max-width="24rem" @close="showCurrencyModal = false">
      <div class="currency-modal">
        <p class="currency-hint">{{ $t('more.shop.currency.lead') }}</p>

        <div class="currency-chips">
          <span v-for="c in currencyList" :key="c" class="currency-chip">
            {{ c }}
            <button type="button" @click="removeCurrency(c)" class="currency-chip-rm">✕</button>
          </span>
          <span v-if="!currencyList.length" class="currency-empty">{{ $t('more.shop.currency.empty') }}</span>
        </div>

        <div class="currency-add-row">
          <input
            v-model="currencyInput"
            type="text"
            maxlength="3"
            class="field-input currency-input"
            :placeholder="CURRENCY_PLACEHOLDER"
            @keydown.enter.prevent="addCurrency"
          />
          <button type="button" @click="addCurrency" class="btn-add-currency">{{ $t('common.actions.add') }}</button>
        </div>

        <div class="currency-actions">
          <button type="button" @click="showCurrencyModal = false" class="btn-cancel-sm">{{ $t('common.actions.cancel') }}</button>
          <button type="button" :disabled="saveCurrencies.isPending.value" @click="saveCurrencySettings" class="btn-save-sm">
            {{ saveCurrencies.isPending.value ? $t('common.actions.saving') : $t('common.actions.save') }}
          </button>
        </div>
      </div>
    </AdminModal>

    <ShippingCountriesModal :open="showShippingModal" @close="showShippingModal = false" />

    <ConfirmDialog
      :open="confirmId !== null"
      :message="$t('more.shop.deleteConfirm')"
      :loading="remove.isPending.value"
      @confirm="confirmDelete"
      @cancel="confirmId = null"
    />
  </AdminLayout>
</template>

<style scoped src="./admin-table.css" />
<style scoped>
.btn-currencies {
  padding: 0.375rem 0.875rem;
  border-radius: 0.375rem;
  font-size: var(--fs-sm);
  font-weight: 500;
  background: transparent;
  border: 1px solid var(--c-333333);
  color: var(--c-64748b);
  cursor: pointer;
  transition: background 100ms, color 100ms;
}
.btn-currencies:hover { background: var(--c-1a1a1a); color: var(--c-94a3b8); }

.cover-thumb {
  width: 2.25rem; height: 2.25rem; border-radius: 0.25rem;
  object-fit: cover; border: 1px solid var(--c-222222);
}
.cover-placeholder {
  width: 2.25rem; height: 2.25rem; border-radius: 0.25rem;
  background: var(--c-1a1a1a); border: 1px solid var(--c-222222);
  display: flex; align-items: center; justify-content: center;
  font-size: var(--fs-base);
}

.type-badge {
  display: inline-block; padding: 0.15rem 0.5rem;
  border-radius: 0.25rem; border: 1px solid;
  font-size: var(--fs-2xs); font-weight: 600; letter-spacing: 0.04em;
}

.price-chip {
  display: inline-block; font-size: var(--fs-xs); color: var(--c-64748b);
  margin-right: 0.25rem; white-space: nowrap;
}

.cat-chip {
  display: inline-block; font-size: var(--fs-2xs); font-weight: 500;
  padding: 0.1rem 0.4rem; border-radius: 0.25rem; margin: 0.1rem 0.2rem 0.1rem 0;
  background: var(--c-1e1e1e); border: 1px solid var(--c-2a2a2a); color: var(--c-94a3b8); white-space: nowrap;
}

.status-badge {
  display: inline-block; padding: 0.15rem 0.5rem;
  border-radius: 0.25rem; border: 1px solid; font-size: var(--fs-2xs); font-weight: 600;
}
.status-available   { background: color-mix(in srgb, var(--c-34d399) 13%, transparent); color: var(--c-34d399); border-color: color-mix(in srgb, var(--c-34d399) 27%, transparent); }
.status-presale     { background: color-mix(in srgb, var(--c-fbbf24) 13%, transparent); color: var(--c-fbbf24); border-color: color-mix(in srgb, var(--c-fbbf24) 27%, transparent); }
.status-unavailable { background: color-mix(in srgb, var(--c-333333) 13%, transparent); color: var(--c-555555); border-color: color-mix(in srgb, var(--c-333333) 27%, transparent); }

/* Photos section */
.photos-divider {
  font-size: var(--fs-2xs); font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase;
  color: var(--c-475569); border-top: 1px solid var(--c-252525); margin-top: 1.5rem;
  padding-top: 0.875rem; margin-bottom: 0.75rem;
}
.rp-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(80px, 1fr)); gap: 0.5rem; }
.rp-card {
  position: relative; border: 1px solid var(--c-222222); border-radius: var(--radius-card); overflow: hidden;
  cursor: grab; background: var(--c-141414); transition: opacity 0.15s;
}
.rp-card:active { cursor: grabbing; }
.rp-dragging { opacity: 0.35; }
.rp-thumb { width: 100%; aspect-ratio: 1; object-fit: cover; display: block; }
.rp-del {
  position: absolute; top: 3px; right: 3px; width: 18px; height: 18px; border-radius: 50%;
  background: color-mix(in srgb, var(--c-141414) 80%, transparent); border: 1px solid var(--c-3a1212); color: var(--c-f87171);
  font-size: var(--fs-2xs); cursor: pointer; display: flex; align-items: center; justify-content: center;
}
.rp-del:hover { background: var(--c-3f1212); }
.rp-empty { font-size: var(--fs-sm); color: var(--c-475569); padding: 0.5rem 0; }
.rp-order-row { display: flex; justify-content: flex-end; margin-top: 0.5rem; }
.rp-btn-save {
  padding: 0.3rem 0.875rem; border-radius: 0.375rem; font-size: var(--fs-xs); font-weight: 600;
  cursor: pointer; background: var(--c-2a2a2a); border: 1px solid var(--c-444444); color: var(--c-d0d0d0);
}
.rp-btn-save:hover { background: var(--c-333333); }
.rp-add { margin-top: 0.875rem; display: flex; flex-direction: column; gap: 0.375rem; }
.rp-add-title { font-size: var(--fs-xs); font-weight: 600; color: var(--c-475569); text-transform: uppercase; letter-spacing: 0.05em; }
.rp-upload-row { display: flex; gap: 0.5rem; }
.rp-btn-upload {
  padding: 0.35rem 1rem; border-radius: 0.375rem; font-size: var(--fs-xs); font-weight: 600;
  cursor: pointer; background: var(--c-333333); border: 1px solid var(--c-888888-line); color: var(--c-ffffff);
}
.rp-btn-upload:hover:not(:disabled) { background: var(--c-888888-line); }
.rp-btn-upload:disabled { opacity: 0.4; cursor: default; }
.hidden { display: none; }

/* Currency modal */
.currency-modal { display: flex; flex-direction: column; gap: 1rem; }
.currency-hint { font-size: var(--fs-sm); color: var(--c-64748b); }
.currency-chips { display: flex; flex-wrap: wrap; gap: 0.375rem; min-height: 2rem; }
.currency-chip {
  display: flex; align-items: center; gap: 0.3rem;
  padding: 0.25rem 0.5rem; border-radius: 0.25rem;
  background: var(--c-1e1e1e); border: 1px solid var(--c-333333);
  font-size: var(--fs-xs); font-weight: 600; color: var(--c-94a3b8); letter-spacing: 0.05em;
}
.currency-chip-rm {
  color: var(--c-475569); background: none; border: none; cursor: pointer; font-size: var(--fs-2xs); padding: 0;
}
.currency-chip-rm:hover { color: var(--c-f87171); }
.currency-empty { font-size: var(--fs-xs); color: var(--c-334155); }
.currency-add-row { display: flex; gap: 0.5rem; }
.field { display: flex; flex-direction: column; gap: 0.25rem; }
.field-label { font-size: var(--fs-xs); font-weight: 500; color: var(--c-94a3b8); }
.field-input {
  background: var(--c-141414); border: 1px solid var(--c-2a2a2a); border-radius: 0.375rem;
  color: var(--c-e2e8f0); font-size: var(--fs-sm); padding: 0.4375rem 0.625rem;
  outline: none; transition: border-color 120ms; width: 100%;
}
.field-input:focus { border-color: var(--c-555555-line); }
.field-input--error { border-color: var(--c-f87171) !important; }
.field-error { font-size: var(--fs-xs); color: var(--c-f87171); }
.currency-input { width: 5rem; text-transform: uppercase; letter-spacing: 0.05em; }
.btn-add-currency {
  padding: 0.4rem 0.75rem; border-radius: 0.375rem; font-size: var(--fs-sm); font-weight: 600;
  background: var(--c-2a2a2a); border: 1px solid var(--c-444444); color: var(--c-d0d0d0); cursor: pointer;
}
.btn-add-currency:hover { background: var(--c-333333); }
.currency-actions { display: flex; justify-content: flex-end; gap: 0.5rem; padding-top: 0.5rem; border-top: 1px solid var(--c-1e1e1e); }
.btn-cancel-sm {
  padding: 0.35rem 0.875rem; border-radius: 0.375rem; font-size: var(--fs-sm); font-weight: 500;
  background: transparent; border: 1px solid var(--c-2a2a2a); color: var(--c-64748b); cursor: pointer;
}
.btn-save-sm {
  padding: 0.35rem 0.875rem; border-radius: 0.375rem; font-size: var(--fs-sm); font-weight: 600;
  background: var(--c-333333); border: 1px solid var(--c-555555-line); color: var(--c-ffffff); cursor: pointer;
}
.btn-save-sm:hover:not(:disabled) { background: var(--c-444444); }
.btn-save-sm:disabled { opacity: 0.4; cursor: default; }

/* Categories modal */
.cat-modal { display: flex; flex-direction: column; gap: 0.875rem; }
.cat-list { display: flex; flex-direction: column; gap: 0.1875rem; max-height: 12rem; overflow-y: auto; }
.cat-empty { font-size: var(--fs-xs); color: var(--c-334155); padding: 0.25rem 0; }
.cat-row {
  display: flex; align-items: center; gap: 0.5rem;
  padding: 0.375rem 0.625rem; border-radius: 0.25rem;
  border: 1px solid transparent; cursor: pointer;
  transition: background 100ms, border-color 100ms;
}
.cat-row:hover { background: var(--c-181818); }
.cat-row--active { background: var(--c-1a1a1a); border-color: var(--c-333333); }
.cat-name { font-size: var(--fs-sm); font-weight: 500; color: var(--c-d0d0d0); flex: 1; min-width: 0; }
.cat-desc { font-size: var(--fs-xs); color: var(--c-475569); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 10rem; }
.cat-del {
  color: var(--c-475569); background: none; border: none; cursor: pointer; font-size: var(--fs-2xs);
  padding: 0.2rem 0.3rem; border-radius: 0.25rem; flex-shrink: 0;
}
.cat-del:hover { color: var(--c-f87171); background: var(--c-1a0a0a); }
.cat-form-title {
  font-size: var(--fs-2xs); font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em;
  color: var(--c-475569); border-top: 1px solid var(--c-222222); padding-top: 0.875rem;
}
.cat-actions { display: flex; justify-content: flex-end; gap: 0.5rem; padding-top: 0.25rem; }
</style>
