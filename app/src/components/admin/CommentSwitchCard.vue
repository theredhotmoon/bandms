<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { toast } from 'vue-sonner'
import { useCommentSwitch } from '@/composables/useCommentSwitch'
import { saveErrorMessage } from '@/api/client'

/**
 * The site-wide switch for news comments — the band's brake for a spam wave.
 * It is the `comments` website module; Website modules shows the same row.
 * Off takes effect on the next page view: the public comment island asks the
 * API, which answers "disabled" from this switch.
 */
const { t } = useI18n()
const { query, enabled, set } = useCommentSwitch()

async function onToggle(event: Event) {
  const on = (event.target as HTMLInputElement).checked
  try {
    await set.mutateAsync(on)
    toast.success(t(on ? 'content.comments.switch.onDone' : 'content.comments.switch.offDone'))
  } catch (e) {
    // Put the box back to what the server still holds.
    ;(event.target as HTMLInputElement).checked = !on
    toast.error(saveErrorMessage(e, t('content.comments.failed')))
  }
}
</script>

<template>
  <section class="cs" data-testid="comment-switch">
    <h2 class="cs-title">{{ $t('content.comments.switch.title') }}</h2>
    <!-- A failed read must not take the brake away: the toggle stays (shown on,
         the composable's fail-open default) and the error sits above it. -->
    <p v-if="query.isError.value" class="cs-hint cs-error" data-testid="comments-switch-load-failed">{{ $t('content.comments.switch.loadFailed') }}</p>
    <label class="cs-toggle">
      <input
        type="checkbox"
        :checked="enabled"
        :disabled="query.isPending.value || set.isPending.value"
        data-testid="comments-site-switch"
        @change="onToggle"
      />
      <span>{{ $t('content.comments.switch.label') }}</span>
    </label>
    <p v-if="query.isSuccess.value && !enabled" class="cs-off" role="status" data-testid="comments-off-notice">
      {{ $t('content.comments.switch.offNotice') }}
    </p>
    <p class="cs-hint">{{ $t('content.comments.switch.hint') }}</p>
  </section>
</template>

<style scoped>
.cs {
  margin-bottom: 1.25rem; padding: 0.875rem 1rem;
  border: 1px solid var(--c-222222); border-radius: var(--radius-card); background: var(--c-111111);
}
.cs-title { font-size: var(--fs-sm); font-weight: 600; color: var(--c-e2e8f0); margin-bottom: 0.5rem; }
.cs-toggle {
  display: inline-flex; align-items: center; gap: 0.5rem; cursor: pointer;
  font-size: var(--fs-sm); color: var(--c-d0d0d0);
}
.cs-off {
  margin-top: 0.5rem; padding: 0.4rem 0.6rem; border-radius: 0.375rem;
  border: 1px solid var(--c-334155-line); background: var(--c-0d0d0d);
  font-size: var(--fs-sm); color: var(--c-e2e8f0);
}
.cs-hint { margin-top: 0.5rem; font-size: var(--fs-xs); color: var(--c-94a3b8); }
.cs-error { color: var(--c-f87171); }
</style>
