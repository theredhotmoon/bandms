<script setup lang="ts">
import { computed, reactive, watch } from 'vue'
import { useDirtyGuard, useModalGuard } from '@/composables/useDirtyGuard'
import PromotionCountryPicker from './PromotionCountryPicker.vue'
import type { PromotionGroup, PromotionGroupPayload } from '@/types/promotion'

const props = defineProps<{
  initial?: PromotionGroup | null
  loading?: boolean
  errors?: Record<string, string[]>
}>()

const emit = defineEmits<{ submit: [PromotionGroupPayload]; cancel: [] }>()

const form = reactive({ name: '', url: '', countries: [] as string[], requested: false, is_moderated: false, notes: '' })

const { isDirty, markClean } = useDirtyGuard(() => form)
const { cancel } = useModalGuard(isDirty, () => emit('cancel'))

watch(() => props.initial, (group) => {
  form.name = group?.name ?? ''
  form.url = group?.url ?? ''
  form.countries = [...(group?.countries ?? [])]
  form.requested = group?.membership === 'requested'
  form.is_moderated = group?.is_moderated ?? false
  form.notes = group?.notes ?? ''
  markClean()
}, { immediate: true })

// The API names the offending entry (`countries.0`).
const countryError = computed(() => {
  const key = Object.keys(props.errors ?? {}).find(k => k === 'countries' || k.startsWith('countries.'))
  return key ? props.errors?.[key]?.[0] : undefined
})

function submit(): void {
  emit('submit', {
    name: form.name.trim(),
    url: form.url.trim(),
    countries: [...form.countries],
    membership: form.requested ? 'requested' : 'member',
    is_moderated: form.is_moderated,
    notes: form.notes.trim() || null,
  })
}
</script>

<template>
  <form class="flex flex-col gap-4" @submit.prevent="submit">
    <div>
      <label class="field-label" for="promo-group-name">{{ $t('content.promotion.groups.fields.name') }} <span class="field-req">*</span></label>
      <input id="promo-group-name" v-model="form.name" required maxlength="160" class="field-input" data-testid="promo-group-name" :placeholder="$t('content.promotion.groups.fields.namePlaceholder')" />
      <p v-if="errors?.name" class="field-error">{{ errors.name[0] }}</p>
    </div>

    <div>
      <label class="field-label" for="promo-group-url">{{ $t('content.promotion.groups.fields.url') }} <span class="field-req">*</span></label>
      <input id="promo-group-url" v-model="form.url" required type="url" inputmode="url" maxlength="2048" class="field-input" data-testid="promo-group-url" :placeholder="$t('content.promotion.groups.fields.urlPlaceholder')" />
      <p v-if="errors?.url" class="field-error" data-testid="promo-group-url-error">{{ errors.url[0] }}</p>
    </div>

    <div>
      <label class="field-label" for="promo-group-country">{{ $t('content.promotion.countries.label') }}</label>
      <PromotionCountryPicker v-model="form.countries" input-id="promo-group-country" />
      <p class="field-hint">{{ $t('content.promotion.countries.hint') }}</p>
      <p v-if="countryError" class="field-error">{{ countryError }}</p>
    </div>

    <div>
      <label class="checkbox-item">
        <input v-model="form.requested" type="checkbox" data-testid="promo-group-requested" />
        {{ $t('content.promotion.joining.field') }}
      </label>
      <p class="field-hint">{{ $t('content.promotion.joining.fieldHint') }}</p>
    </div>

    <div>
      <label class="checkbox-item">
        <input v-model="form.is_moderated" type="checkbox" data-testid="promo-group-moderated" />
        {{ $t('content.promotion.groups.fields.moderated') }}
      </label>
      <p class="field-hint">{{ $t('content.promotion.groups.fields.moderatedHint') }}</p>
    </div>

    <div>
      <label class="field-label" for="promo-group-notes">{{ $t('content.promotion.groups.fields.notes') }}</label>
      <textarea id="promo-group-notes" v-model="form.notes" rows="3" maxlength="2000" class="field-input" :placeholder="$t('content.promotion.groups.fields.notesPlaceholder')" />
      <p v-if="errors?.notes" class="field-error">{{ errors.notes[0] }}</p>
    </div>

    <div class="flex gap-2 justify-end pt-1">
      <button type="button" class="btn-ghost" @click="cancel()">{{ $t('common.actions.cancel') }}</button>
      <button type="submit" :disabled="loading" class="btn-primary" data-testid="promo-group-save">
        {{ loading ? $t('common.actions.saving') : (initial ? $t('common.actions.update') : $t('common.actions.create')) }}
      </button>
    </div>
  </form>
</template>

<style scoped src="../form-styles.css" />
