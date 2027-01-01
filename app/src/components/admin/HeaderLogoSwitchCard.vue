<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { toast } from 'vue-sonner'
import { useBandProfile } from '@/composables/useBandProfile'
import { reportSaveError } from '@/utils/formErrors'

/**
 * Shows the band's logo in the public site's top-left corner instead of its
 * name. Saves on its own, apart from the profile form and the logo pins.
 */
const { t } = useI18n()
const { query, update } = useBandProfile()

const enabled = computed(() => query.data.value?.show_header_logo === true)
// `logo_url` is the default logo; the site shows the name when there is none.
const hasLogo = computed(() => {
  const p = query.data.value
  return !!p && (!!p.logo_url || !!p.logos?.some(l => l.id === p.website_logo_id))
})

async function onToggle(event: Event) {
  const box = event.target as HTMLInputElement
  const on = box.checked
  try {
    await update.mutateAsync({ show_header_logo: on })
    toast.success(t(on ? 'band.logos.header.onDone' : 'band.logos.header.offDone'))
  } catch (e) {
    // Put the box back to what the server still holds.
    box.checked = !on
    reportSaveError(e, t('band.profile.logoSaveFailed'))
  }
}
</script>

<template>
  <section class="hl" data-testid="header-logo">
    <h3 class="hl-title">{{ $t('band.logos.header.title') }}</h3>
    <label class="hl-toggle">
      <input
        type="checkbox"
        :checked="enabled"
        :disabled="!query.data.value || update.isPending.value"
        data-testid="header-logo-switch"
        @change="onToggle"
      />
      <span>{{ $t('band.logos.header.label') }}</span>
    </label>
    <p v-if="enabled && !hasLogo" class="hl-notice" role="status" data-testid="header-logo-missing">
      {{ $t('band.logos.header.noLogo') }}
    </p>
    <p class="hl-hint">{{ $t('band.logos.header.hint') }}</p>
  </section>
</template>

<style scoped>
.hl {
  margin-bottom: 2rem; padding: 1rem 1.25rem;
  border: 1px solid var(--c-2a2a2a); border-radius: var(--radius-card); background: var(--c-111111);
}
.hl-title { font-size: var(--fs-sm); font-weight: 600; color: var(--c-e2e8f0); margin-bottom: 0.5rem; }
.hl-toggle {
  display: inline-flex; align-items: center; gap: 0.5rem; cursor: pointer;
  font-size: var(--fs-sm); color: var(--c-d0d0d0);
}
.hl-notice {
  margin-top: 0.5rem; padding: 0.4rem 0.6rem; border-radius: 0.375rem;
  border: 1px solid var(--c-334155-line); background: var(--c-0d0d0d);
  font-size: var(--fs-sm); color: var(--c-e2e8f0);
}
.hl-hint { margin-top: 0.5rem; font-size: var(--fs-xs); color: var(--c-94a3b8); }
</style>
