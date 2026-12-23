<script setup lang="ts">
import { usePromotionCountries } from '@/composables/usePromotionCountries'

/** A group's countries as small tags, named in the panel's language. */
defineProps<{ countries: readonly string[] }>()

const { countryLabel } = usePromotionCountries()
</script>

<template>
  <span v-if="countries.length" class="pct-tags">
    <span v-for="code in countries" :key="code" class="pct-tag" data-testid="promo-country-tag" :data-code="code">{{ countryLabel(code) }}</span>
  </span>
</template>

<style scoped>
.pct-tags { display: inline-flex; flex-wrap: wrap; gap: 0.25rem; vertical-align: middle; }
.pct-tag { padding: 0 0.4rem; border: 1px solid var(--c-333333); border-radius: 999px; font-size: var(--fs-2xs); line-height: 1.6; color: var(--c-94a3b8); white-space: nowrap; }
</style>
