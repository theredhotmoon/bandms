<script setup lang="ts">
import { computed } from 'vue'
import { usePromotionCountries } from '@/composables/usePromotionCountries'

/** Any number of countries, "International" among them, added one at a time. */
const model = defineModel<string[]>({ required: true })
defineProps<{ inputId: string }>()

const { countryChoices, countryLabel } = usePromotionCountries()
const addable = computed(() => countryChoices.value.filter(c => !model.value.includes(c.code)))

function add(event: Event): void {
  const select = event.target as HTMLSelectElement
  if (select.value) model.value = [...model.value, select.value]
  // Back to the prompt, ready for the next one.
  select.value = ''
}

function remove(code: string): void {
  model.value = model.value.filter(c => c !== code)
}
</script>

<template>
  <div>
    <div v-if="model.length" class="pcp-chips">
      <span v-for="code in model" :key="code" class="pcp-chip" data-testid="promo-country-chip" :data-code="code">
        {{ countryLabel(code) }}
        <button type="button" class="pcp-remove" :aria-label="$t('content.promotion.countries.remove', { country: countryLabel(code) })" @click="remove(code)">✕</button>
      </span>
    </div>
    <select :id="inputId" class="field-input" data-testid="promo-country-add" @change="add">
      <option value="">{{ $t('content.promotion.countries.add') }}</option>
      <option v-for="c in addable" :key="c.code" :value="c.code">{{ c.label }}</option>
    </select>
  </div>
</template>

<style scoped src="../form-styles.css" />
<style scoped>
.pcp-chips { display: flex; flex-wrap: wrap; gap: 0.375rem; margin-bottom: 0.5rem; }
.pcp-chip { display: inline-flex; align-items: center; gap: 0.4rem; padding: 0.15rem 0.6rem; border: 1px solid var(--c-333333); border-radius: 999px; font-size: var(--fs-xs); color: var(--c-cbd5e1); }
.pcp-remove { color: var(--c-94a3b8); cursor: pointer; }
.pcp-remove:hover { color: var(--c-f87171); }
</style>
