<script setup lang="ts">
import { computed } from 'vue'
import { usePromotionCountries } from '@/composables/usePromotionCountries'
import { usedCountries } from '@/utils/promotion'
import type { PromotionGroup } from '@/types/promotion'

/**
 * Narrows a list of groups to one country. Offers only the countries those
 * groups are tagged with, and is absent while none of them has a tag.
 */
const props = defineProps<{ groups: readonly PromotionGroup[] }>()
const model = defineModel<string>({ required: true })

const { countryChoices } = usePromotionCountries()
const options = computed(() => {
  const used = usedCountries(props.groups)
  return countryChoices.value.filter(c => used.has(c.code))
})
// A country whose last group lost its tag is no longer a filter (see
// groupsInCountry), so the select says "all" rather than showing a blank.
const shown = computed(() => options.value.some(c => c.code === model.value) ? model.value : '')
</script>

<template>
  <select
    v-if="options.length"
    class="filter-select"
    :value="shown"
    :aria-label="$t('content.promotion.countries.filter')"
    data-testid="promo-country-filter"
    @change="model = ($event.target as HTMLSelectElement).value"
  >
    <option value="">{{ $t('content.promotion.countries.all') }}</option>
    <option v-for="c in options" :key="c.code" :value="c.code">{{ c.label }}</option>
  </select>
</template>

<style scoped src="../../../views/admin/admin-table.css" />
