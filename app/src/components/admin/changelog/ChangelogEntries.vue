<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { ChangelogRelease } from '@/utils/changelog'
import ChangelogInline from './ChangelogInline.vue'

const props = defineProps<{ releases: ChangelogRelease[] }>()
const { t, locale } = useI18n()

// ~90 entries and growing: the newest page first, the rest on request.
const PAGE = 15
const shown = ref(PAGE)
const visible = computed(() => props.releases.slice(0, shown.value))

// Explicit branches rather than a computed key, so check-i18n-keys sees every
// key (same reason as roleLabel in AdminLayout). An unknown heading is shown
// as written.
function sectionLabel(heading: string): string {
  switch (heading.toLowerCase()) {
    case 'added':    return t('shell.changelog.sections.added')
    case 'changed':  return t('shell.changelog.sections.changed')
    case 'fixed':    return t('shell.changelog.sections.fixed')
    case 'removed':  return t('shell.changelog.sections.removed')
    case 'security': return t('shell.changelog.sections.security')
    default:         return heading
  }
}

function formatDate(iso: string): string {
  const d = new Date(`${iso}T12:00:00`)
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString(locale.value, { day: 'numeric', month: 'long', year: 'numeric' })
}
</script>

<template>
  <div v-if="releases.length === 0" class="cl-empty">{{ $t('shell.changelog.empty') }}</div>
  <ol v-else class="cl-list">
    <li v-for="r in visible" :key="`${r.date}-${r.title ?? r.version}`" class="cl-release" data-testid="changelog-release">
      <div class="cl-head">
        <time class="cl-date" :datetime="r.date">{{ formatDate(r.date) }}</time>
        <h2 class="cl-title">{{ r.title ?? r.version }}</h2>
      </div>
      <section v-for="(s, si) in r.sections" :key="si" class="cl-section">
        <h3 v-if="s.heading" class="cl-section-heading">{{ sectionLabel(s.heading) }}</h3>
        <ul class="cl-items">
          <li v-for="(item, ii) in s.items" :key="ii" :class="item.bullet ? 'cl-item' : 'cl-para'">
            <ChangelogInline :parts="item.parts" />
            <ul v-if="item.children.length" class="cl-items cl-items--nested">
              <li v-for="(child, ci) in item.children" :key="ci" class="cl-item">
                <ChangelogInline :parts="child.parts" />
              </li>
            </ul>
          </li>
        </ul>
      </section>
    </li>
  </ol>
  <button v-if="shown < releases.length" type="button" class="btn-edit cl-more" @click="shown += PAGE">
    {{ $t('shell.changelog.showOlder') }}
  </button>
</template>

<style scoped>
.cl-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 1rem; }
.cl-release {
  padding: 1.125rem 1.25rem;
  border: 1px solid var(--c-222222);
  border-radius: var(--radius-card);
  background: var(--c-111111);
}
.cl-head { display: flex; flex-direction: column; gap: 0.2rem; margin-bottom: 0.75rem; }
.cl-date { font-size: var(--fs-2xs); font-weight: 600; text-transform: uppercase; letter-spacing: var(--track-caps); color: var(--c-888888); }
.cl-title { font-size: var(--fs-base); font-weight: 700; color: var(--c-e2e8f0); }
.cl-title::first-letter { text-transform: uppercase; }
.cl-section + .cl-section { margin-top: 0.75rem; }
.cl-section-heading { font-size: var(--fs-xs); font-weight: 700; color: var(--c-c0c0c0); margin-bottom: 0.35rem; }
.cl-items { margin: 0; padding-left: 1.1rem; display: flex; flex-direction: column; gap: 0.4rem; font-size: var(--fs-sm); line-height: 1.55; color: var(--c-aaaaaa); }
.cl-items--nested { margin-top: 0.35rem; }
.cl-item { list-style: disc; }
.cl-para { list-style: none; margin-left: -1.1rem; }
.cl-empty { font-size: var(--fs-sm); color: var(--c-888888); }
.cl-more { align-self: flex-start; }
</style>
