<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { toast } from 'vue-sonner'
import AdminModal from '@/components/admin/AdminModal.vue'
import { useShippingCountries } from '@/composables/useShippingCountries'
import { useUiLang } from '@/composables/useUiLang'
import { countryName, parseCountryCode } from '@/utils/countryCodes'
import { reportSaveError } from '@/utils/formErrors'

/**
 * Where the shop ships to. Checkout hands this list to Stripe, whose page then
 * offers only these countries for the fan's shipping address. Read at checkout
 * time, so a save needs no site rebuild.
 */
const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: [] }>()

const { t } = useI18n()
const { uiLang } = useUiLang()
const { query, save } = useShippingCountries()

const CODE_PLACEHOLDER = 'PL' // i18n-ignore: ISO 3166 code

const list = ref<string[]>([])
const input = ref('')
const inputInvalid = ref(false)
const modal = ref<InstanceType<typeof AdminModal> | null>(null)

const saved = computed(() => query.data.value?.countries)
const supported = computed(() => query.data.value?.supported ?? [])
// Set once the list holds what was saved, so nothing claims "empty" while
// the request is still on its way.
const loaded = ref(false)

function reset(countries: string[]) {
  list.value = [...countries]
  input.value = ''
  inputInvalid.value = false
  loaded.value = true
}

// Each opening starts from what is saved — on opening only, so a background
// refetch (window focus) never replaces edits the band has not saved.
watch(() => props.open, (open) => {
  loaded.value = false
  if (open && saved.value) reset(saved.value)
}, { immediate: true })
// The first answer, when the modal was opened before it arrived.
watch(saved, (countries) => {
  if (props.open && !loaded.value && countries) reset(countries)
})

const dirty = computed(() => loaded.value && !!saved.value && saved.value.join(',') !== list.value.join(','))

const named = computed(() =>
  list.value.map(code => ({ code, name: countryName(code, uiLang.value) ?? code })),
)

function add() {
  const code = parseCountryCode(input.value, list.value, supported.value)
  inputInvalid.value = code === null && input.value.trim() !== ''
  if (!code) return
  list.value.push(code)
  input.value = ''
}

function remove(code: string) {
  list.value = list.value.filter(c => c !== code)
}

async function submit() {
  try {
    await save.mutateAsync(list.value)
    toast.success(t('more.shop.shippingSaved'))
    emit('close')
  } catch (e) {
    reportSaveError(e, t('more.shop.shippingFailed'))
  }
}
</script>

<template>
  <AdminModal
    ref="modal"
    :open="open"
    :title="$t('more.shop.ship.modalTitle')"
    max-width="32rem"
    :dirty="dirty"
    @close="emit('close')"
  >
    <div class="ship-modal" data-testid="shipping-countries">
      <p class="ship-hint">{{ $t('more.shop.ship.lead') }}</p>

      <p v-if="query.isError.value" class="ship-error">{{ $t('more.shop.ship.loadFailed') }}</p>
      <p v-else-if="!loaded" class="ship-hint">{{ $t('common.state.loading') }}</p>
      <div v-else class="ship-chips">
        <span v-for="c in named" :key="c.code" class="ship-chip" :title="c.name" :data-code="c.code">
          {{ c.code }}
          <span class="ship-chip-name">{{ c.name }}</span>
          <button
            type="button"
            class="ship-chip-rm"
            :aria-label="$t('more.shop.ship.remove', { country: c.name })"
            @click="remove(c.code)"
          >✕</button>
        </span>
        <span v-if="!list.length" class="ship-empty">{{ $t('more.shop.ship.empty') }}</span>
      </div>

      <div class="ship-add-row">
        <input
          v-model="input"
          type="text"
          maxlength="2"
          class="field-input ship-input"
          :class="{ 'field-input--error': inputInvalid }"
          :placeholder="CODE_PLACEHOLDER"
          :aria-label="$t('more.shop.ship.codeLabel')"
          data-testid="shipping-country-input"
          @input="inputInvalid = false"
          @keydown.enter.prevent="add"
        />
        <button type="button" class="btn-add" data-testid="shipping-country-add" @click="add">{{ $t('common.actions.add') }}</button>
      </div>
      <p v-if="inputInvalid" class="ship-error">{{ $t('more.shop.ship.unknown') }}</p>

      <div class="ship-actions">
        <button type="button" class="btn-cancel-sm" @click="modal?.requestClose()">{{ $t('common.actions.cancel') }}</button>
        <button
          type="button"
          class="btn-save-sm"
          data-testid="shipping-countries-save"
          :disabled="!loaded || !list.length || !dirty || save.isPending.value"
          @click="submit"
        >
          {{ save.isPending.value ? $t('common.actions.saving') : $t('common.actions.save') }}
        </button>
      </div>
      <p v-if="loaded && !list.length" class="ship-error">{{ $t('more.shop.ship.needOne') }}</p>
    </div>
  </AdminModal>
</template>

<style scoped>
.ship-modal { display: flex; flex-direction: column; gap: 1rem; }
.ship-hint { font-size: var(--fs-sm); color: var(--c-64748b); }
.ship-error { font-size: var(--fs-xs); color: var(--c-f87171); }
.ship-chips { display: flex; flex-wrap: wrap; gap: 0.375rem; min-height: 2rem; max-height: 14rem; overflow-y: auto; }
.ship-chip {
  display: flex; align-items: center; gap: 0.3rem;
  padding: 0.25rem 0.5rem; border-radius: 0.25rem;
  background: var(--c-1e1e1e); border: 1px solid var(--c-333333);
  font-size: var(--fs-xs); font-weight: 600; color: var(--c-94a3b8); letter-spacing: 0.05em;
}
.ship-chip-name { font-weight: 400; letter-spacing: normal; color: var(--c-64748b); }
.ship-chip-rm { color: var(--c-475569); background: none; border: none; cursor: pointer; font-size: var(--fs-2xs); padding: 0; }
.ship-chip-rm:hover { color: var(--c-f87171); }
.ship-empty { font-size: var(--fs-xs); color: var(--c-64748b); }
.ship-add-row { display: flex; gap: 0.5rem; }
.field-input {
  background: var(--c-141414); border: 1px solid var(--c-2a2a2a); border-radius: 0.375rem;
  color: var(--c-e2e8f0); font-size: var(--fs-sm); padding: 0.4375rem 0.625rem; outline: none;
}
.field-input:focus { border-color: var(--c-555555-line); }
.field-input--error { border-color: var(--c-f87171); }
.ship-input { width: 4.5rem; text-transform: uppercase; letter-spacing: 0.05em; }
.btn-add {
  padding: 0.4rem 0.75rem; border-radius: 0.375rem; font-size: var(--fs-sm); font-weight: 600;
  background: var(--c-2a2a2a); border: 1px solid var(--c-444444); color: var(--c-d0d0d0); cursor: pointer;
}
.btn-add:hover { background: var(--c-333333); }
.ship-actions { display: flex; justify-content: flex-end; gap: 0.5rem; padding-top: 0.5rem; border-top: 1px solid var(--c-1e1e1e); }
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
</style>
