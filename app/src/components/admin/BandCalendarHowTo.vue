<script setup lang="ts">
/**
 * How the band joins and uses the shared "unavailability" Google Calendar.
 *
 * The calendar itself lives in Google (owned by the band account), not here:
 * this panel is the instruction sheet, kept beside the view that reads the
 * calendar so whoever opens the Band Calendar finds it. Collapsed by default
 * — the members read it once, the calendar they read every week.
 */
const MEMBER_STEPS = ['invite', 'noGoogle', 'phone', 'mark'] as const
</script>

<template>
  <details class="howto" data-testid="calendar-howto">
    <summary class="howto-summary">{{ $t('band.calendar.howto.title') }}</summary>

    <div class="howto-body">
      <p class="howto-intro">{{ $t('band.calendar.howto.intro') }}</p>

      <ol class="howto-steps">
        <li v-for="step in MEMBER_STEPS" :key="step" data-testid="calendar-howto-step">
          {{ $t(`band.calendar.howto.steps.${step}`) }}
        </li>
      </ol>

      <h3 class="howto-sub">{{ $t('band.calendar.howto.adminTitle') }}</h3>
      <ul class="howto-admin">
        <li>{{ $t('band.calendar.howto.adminShare') }}</li>
        <li>
          <i18n-t keypath="band.calendar.howto.adminSite" scope="global">
            <template #link><strong>{{ $t('band.calendar.noCalendarsLink') }}</strong></template>
          </i18n-t>
        </li>
      </ul>
    </div>
  </details>
</template>

<style scoped>
.howto {
  background: var(--c-1a1a1a);
  border: 1px solid var(--c-2a2a2a);
  border-radius: 0.5rem;
  margin-bottom: 1.25rem;
}
.howto-summary {
  cursor: pointer;
  padding: 0.875rem 1.25rem;
  font-size: var(--fs-sm);
  font-weight: 600;
  color: var(--c-e2e8f0);
}
.howto-body {
  padding: 0 1.25rem 1.25rem;
  font-size: var(--fs-sm);
  color: var(--c-94a3b8);
  line-height: 1.6;
}
.howto-intro { margin-bottom: 0.75rem; }
.howto-steps { list-style: decimal; padding-left: 1.25rem; display: grid; gap: 0.5rem; }
.howto-sub {
  margin: 1rem 0 0.5rem;
  font-size: var(--fs-xs);
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--c-64748b);
}
.howto-admin { list-style: disc; padding-left: 1.25rem; display: grid; gap: 0.5rem; }
</style>
