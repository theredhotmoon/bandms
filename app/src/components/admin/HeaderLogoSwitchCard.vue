<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { toast } from 'vue-sonner'
import { useBandProfile } from '@/composables/useBandProfile'
import { reportSaveError } from '@/utils/formErrors'
import type { BandLogo } from '@/types/bandLogo'

/**
 * What stands in the public site's top-left corner: the band's logo, its name
 * or both. Each switch saves on its own, apart from the profile form and the
 * logo pins.
 */
const { t } = useI18n()
const { query, update } = useBandProfile()

const showLogo = computed(() => query.data.value?.show_header_logo === true)
const showName = computed(() => query.data.value?.show_header_name !== false)

// The site's own choice (web/src/lib/headerLogo.ts): the "Website logo" pin,
// then the default. Shown here because a pin set long ago quietly wins over a
// logo just made the default.
const defaultLogo = computed(() => query.data.value?.logos?.find(l => l.is_default) ?? null)
const pinnedLogo = computed(() => query.data.value?.logos?.find(l => l.id === query.data.value?.website_logo_id) ?? null)
const logo = computed(() => pinnedLogo.value ?? defaultLogo.value)
const pinOverridesDefault = computed(() =>
  !!pinnedLogo.value && !!defaultLogo.value && pinnedLogo.value.id !== defaultLogo.value.id)

const nameOf = (l: BandLogo) => l.label ?? l.original_name

type Field = 'show_header_logo' | 'show_header_name'

async function onToggle(field: Field, event: Event) {
  const box = event.target as HTMLInputElement
  const on = box.checked
  try {
    await update.mutateAsync({ [field]: on })
    toast.success(t('band.logos.header.saved'))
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
    <div class="hl-toggles">
      <label class="hl-toggle">
        <input
          type="checkbox"
          :checked="showLogo"
          :disabled="!query.data.value || update.isPending.value"
          data-testid="header-logo-switch"
          @change="onToggle('show_header_logo', $event)"
        />
        <span>{{ $t('band.logos.header.logoLabel') }}</span>
      </label>
      <label class="hl-toggle">
        <input
          type="checkbox"
          :checked="showName"
          :disabled="!query.data.value || update.isPending.value"
          data-testid="header-name-switch"
          @change="onToggle('show_header_name', $event)"
        />
        <span>{{ $t('band.logos.header.nameLabel') }}</span>
      </label>
    </div>

    <template v-if="query.data.value">
      <div v-if="showLogo && logo" class="hl-current" data-testid="header-logo-current">
        <img :src="logo.url" alt="" class="hl-preview" />
        <p>
          {{ $t(pinnedLogo ? 'band.logos.header.currentPinned' : 'band.logos.header.currentDefault', { name: nameOf(logo) }) }}
          <template v-if="pinOverridesDefault && defaultLogo">
            {{ $t('band.logos.header.overridesDefault', { name: nameOf(defaultLogo) }) }}
          </template>
        </p>
      </div>
      <p v-else-if="showLogo" class="hl-notice" role="status" data-testid="header-logo-missing">
        {{ $t('band.logos.header.noLogo') }}
      </p>
      <p v-else-if="!showName" class="hl-notice" role="status" data-testid="header-name-kept">
        {{ $t('band.logos.header.nameKept') }}
      </p>
    </template>
    <p class="hl-hint">{{ $t('band.logos.header.hint') }}</p>
  </section>
</template>

<style scoped>
.hl {
  margin-bottom: 2rem; padding: 1rem 1.25rem;
  border: 1px solid var(--c-2a2a2a); border-radius: var(--radius-card); background: var(--c-111111);
}
.hl-title { font-size: var(--fs-sm); font-weight: 600; color: var(--c-e2e8f0); margin-bottom: 0.5rem; }
.hl-toggles { display: flex; flex-direction: column; align-items: flex-start; gap: 0.5rem; }
.hl-toggle {
  display: inline-flex; align-items: center; gap: 0.5rem; cursor: pointer;
  font-size: var(--fs-sm); color: var(--c-d0d0d0);
}
.hl-current, .hl-notice {
  margin-top: 0.75rem; padding: 0.5rem 0.6rem; border-radius: 0.375rem;
  border: 1px solid var(--c-334155-line); background: var(--c-0d0d0d);
  font-size: var(--fs-sm); color: var(--c-e2e8f0);
}
.hl-current { display: flex; align-items: center; gap: 0.75rem; }
/* Dark in both admin themes, like the site's header the logo will stand on. */
.hl-preview {
  height: 44px; width: auto; max-width: 120px; object-fit: contain; flex-shrink: 0;
  box-sizing: content-box; padding: 0.375rem; border-radius: 0.25rem; background: rgba(0, 0, 0, 0.93);
}
.hl-hint { margin-top: 0.5rem; font-size: var(--fs-xs); color: var(--c-94a3b8); }
</style>
