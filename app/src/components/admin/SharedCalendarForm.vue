<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { toast } from 'vue-sonner'
import { useSharedCalendar } from '@/composables/useSharedCalendar'
import { saveErrorMessage } from '@/api/client'

/**
 * The band-wide shared calendar's iCal address — one feed every member
 * writes into, beside each member's own calendar. Admin-only, like the page.
 * Emits `saved` so the calendar beneath can refetch its events.
 */
const emit = defineEmits<{ saved: [] }>()

const { t } = useI18n()
const { query, save } = useSharedCalendar()

const url = ref('')
watch(() => query.data.value, (setting) => {
  if (setting) url.value = setting.url ?? ''
}, { immediate: true })

const dirty = computed(() => !!query.data.value && (query.data.value.url ?? '') !== url.value.trim())

async function submit() {
  try {
    await save.mutateAsync(url.value.trim() || null)
    toast.success(t('band.calendar.shared.saved'))
    emit('saved')
  } catch (e) {
    toast.error(saveErrorMessage(e, t('band.calendar.shared.failed')))
  }
}
</script>

<template>
  <section class="sc" data-testid="shared-calendar">
    <h2 class="sc-title">{{ $t('band.calendar.shared.title') }}</h2>
    <p v-if="query.isError.value" class="sc-hint sc-error">{{ $t('band.calendar.shared.loadFailed') }}</p>
    <form v-else class="sc-form" @submit.prevent="submit">
      <input
        v-model="url" type="url" class="sc-input" autocomplete="off" spellcheck="false"
        :placeholder="$t('band.calendar.shared.placeholder')"
        :aria-label="$t('band.calendar.shared.label')"
        :disabled="query.isPending.value"
        data-testid="shared-calendar-url"
      />
      <button type="submit" class="sc-btn" :disabled="!dirty || save.isPending.value" data-testid="shared-calendar-save">
        {{ $t('band.calendar.shared.save') }}
      </button>
    </form>
    <p class="sc-hint">{{ $t('band.calendar.shared.hint') }}</p>
  </section>
</template>

<style scoped>
.sc {
  margin-bottom: 1.25rem; padding: 0.875rem 1rem;
  border: 1px solid var(--c-222222); border-radius: var(--radius-card); background: var(--c-111111);
}
.sc-title { font-size: var(--fs-sm); font-weight: 600; color: var(--c-e2e8f0); margin-bottom: 0.5rem; }
.sc-form { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
.sc-input {
  flex: 1 1 20rem; min-width: 0; padding: 0.4rem 0.6rem; border-radius: 0.375rem;
  border: 1px solid var(--c-334155-line); background: var(--c-0d0d0d);
  color: var(--c-e2e8f0); font-size: var(--fs-sm);
}
.sc-btn {
  padding: 0.4rem 0.85rem; border-radius: 0.375rem; border: none;
  background: var(--c-e8e8e8); color: var(--c-111111); font-size: var(--fs-sm); font-weight: 600; cursor: pointer;
}
.sc-btn:disabled { cursor: not-allowed; background: var(--c-2a2a2a); color: var(--c-6b6b6b); }
.sc-hint { margin-top: 0.5rem; font-size: var(--fs-xs); color: var(--c-94a3b8); }
.sc-error { color: var(--c-f87171); }
</style>
