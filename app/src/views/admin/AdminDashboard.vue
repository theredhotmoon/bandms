<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { adminUrl } from '@/config/admin'
import { useQuery } from '@tanstack/vue-query'
import AdminLayout from '@/components/admin/AdminLayout.vue'
import CareerLevelWidget from '@/components/admin/CareerLevelWidget.vue'
import AssistantWidget from '@/components/admin/assistant/AssistantWidget.vue'
import PromotionWidget from '@/components/admin/promotion/PromotionWidget.vue'
import { useBands } from '@/composables/useBands'
import { useVenues } from '@/composables/useVenues'
import { useConcerts } from '@/composables/useConcerts'
import { useTags } from '@/composables/useTags'
import { useReleases } from '@/composables/useReleases'
import { useTours } from '@/composables/useTours'
import { useAuth } from '@/composables/useAuth'
import { useBandProfile } from '@/composables/useBandProfile'
import { usePressReleases } from '@/composables/usePressReleases'
import { useClips } from '@/composables/useClips'
import { countOfficialMusicVideos } from '@/utils/clipSources'
import { useEpkVersionHistory } from '@/composables/useEpkVersionHistory'
import EpkVersionHistory from '@/components/admin/EpkVersionHistory.vue'
import { usePosts } from '@/composables/usePosts'
import { useTechRiders } from '@/composables/useTechRiders'
import { reportSaveError } from '@/utils/formErrors'
import { fetchTicketStats } from '@/api/admin'
import type { PressReleaseSummary } from '@/types/press-release'
import type { TechRiderSummary } from '@bandms/rider-core'

const { user, token } = useAuth()
const { t } = useI18n()

const { data: ticketStats } = useQuery({
  queryKey: ['ticket-stats'],
  queryFn: () => fetchTicketStats(token.value!),
  enabled: computed(() => !!token.value),
})

const statCards = computed(() =>
  ticketStats.value
    ? [
        { label: t('dashboard.tickets.total'),       value: ticketStats.value.total },
        { label: t('dashboard.tickets.active'),      value: ticketStats.value.active },
        { label: t('dashboard.tickets.transferred'), value: ticketStats.value.transferred },
        { label: t('dashboard.tickets.scanned'),     value: ticketStats.value.scanned },
      ]
    : [],
)
const epk = useEpkVersionHistory()
const { pendingVersion, publishedVersion } = epk
const { query: bandsQ } = useBands()
const { query: venuesQ } = useVenues()
const { query: concertsQ } = useConcerts()
const { query: tagsQ } = useTags()
const { query: releasesQ } = useReleases()
const { query: toursQ }    = useTours()
const { query: profileQ, update: updateProfile } = useBandProfile()
const { query: pressQ } = usePressReleases()
const { query: videosQ } = useClips()
const { query: postsQ } = usePosts()
const { list: techRidersQ } = useTechRiders()

async function handleLevelUpdate(level: 1 | 2 | 3 | 4) {
  try {
    await updateProfile.mutateAsync({ career_level: level })
  } catch (e) { reportSaveError(e, t('dashboard.career.updateFailed')) }
}

// One figure per content area, all in the same ink: the counts are navigation,
// not a status readout, so a colour per tile would be decoration pretending
// to carry meaning.
const stats = computed(() => [
  { label: t('dashboard.stats.bands'),    count: bandsQ.data.value?.length,    link: adminUrl('bands') },
  { label: t('dashboard.stats.releases'), count: releasesQ.data.value?.length, link: adminUrl('releases') },
  { label: t('dashboard.stats.tours'),    count: toursQ.data.value?.length,    link: adminUrl('tours') },
  { label: t('dashboard.stats.venues'),   count: venuesQ.data.value?.length,   link: adminUrl('venues') },
  { label: t('dashboard.stats.concerts'), count: concertsQ.data.value?.length, link: adminUrl('concerts') },
  { label: t('dashboard.stats.tags'),     count: tagsQ.data.value?.length,     link: adminUrl('tags') },
])


function prRichnessScore(pr: { og_title: string | null; og_image: string | null; featured: boolean; tags: unknown[]; concerts_count: number; posts_count: number; albums_count: number; releases_count: number; tours_count: number; authors_count: number }): number {
  return (
    (pr.og_title   ? 1 : 0) +
    (pr.og_image   ? 1 : 0) +
    (pr.featured   ? 1 : 0) +
    Math.min(pr.tags.length, 3) +
    (pr.concerts_count  > 0 ? 1 : 0) +
    (pr.releases_count  > 0 ? 1 : 0) +
    (pr.albums_count    > 0 ? 1 : 0) +
    (pr.tours_count     > 0 ? 1 : 0) +
    (pr.posts_count     > 0 ? 1 : 0) +
    (pr.authors_count   > 0 ? 1 : 0)
  )
}

const PR_MAX_SCORE = 13

const enhancedPressItems = computed(() => {
  const items = pressQ.data.value ?? []
  return items
    .map((pr: PressReleaseSummary) => ({ pr, score: prRichnessScore(pr) }))
    .sort((a: { score: number }, b: { score: number }) => a.score - b.score)
    .slice(0, 5)
})

const hasTechRiderActive = computed(() =>
  techRidersQ.data.value?.some((r: TechRiderSummary) => r.is_active) ?? false,
)

const avgEnhanceScore = computed(() => {
  const items = pressQ.data.value ?? []
  if (!items.length) return 0
  const sum = items.reduce((acc: number, pr: PressReleaseSummary) => acc + prRichnessScore(pr), 0)
  return Math.round((sum / items.length / PR_MAX_SCORE) * 100)
})
</script>

<template>
  <AdminLayout>
    <div class="p-8 max-w-5xl">
      <div class="mb-8">
        <h1 class="page-title">
          {{ user ? $t('dashboard.welcomeNamed', { name: user.first_name }) : $t('dashboard.welcome') }}
        </h1>
        <p class="page-sub">{{ $t('dashboard.subtitle') }}</p>
      </div>

      <nav class="stat-strip" :aria-label="$t('dashboard.stats.label')">
        <RouterLink
          v-for="s in stats"
          :key="s.label"
          :to="s.link"
          class="stat-cell"
        >
          <span class="stat-figure">{{ s.count ?? '—' }}</span>
          <span class="stat-label">{{ s.label }}</span>
        </RouterLink>
      </nav>

      <!-- EPK Versions widget -->
      <div class="readiness-widget" v-if="epk.loaded.value">
        <div class="readiness-header">
          <div>
            <div class="readiness-title">{{ $t('dashboard.epk.title') }}</div>
            <div class="readiness-sub">
              <span v-if="publishedVersion">{{ $t('dashboard.epk.live', { version: publishedVersion.version_number, date: publishedVersion.published_at?.slice(0,10) }) }}</span>
              <span v-else style="color:var(--c-f87171);">{{ $t('dashboard.epk.none') }}</span>
            </div>
          </div>
          <div class="epk-header-actions">
            <button type="button" class="epk-create-link" @click="epk.open.value = true">{{ $t('dashboard.epk.allVersions') }}</button>
            <RouterLink :to="adminUrl('band-profile')" class="epk-create-link">{{ $t('dashboard.epk.createSnapshot') }}</RouterLink>
          </div>
        </div>

        <div v-if="pendingVersion" class="epk-pending">
          <div class="epk-pending-badge">{{ $t('dashboard.epk.pendingBadge') }}</div>
          <div class="epk-pending-meta">
            <span class="epk-version-num">v{{ pendingVersion.version_number }}</span>
            <span class="epk-pending-date">{{ pendingVersion.created_at?.slice(0,10) }}</span>
            <span v-if="pendingVersion.release_reason" class="epk-pending-reason">{{ pendingVersion.release_reason }}</span>
          </div>
          <div class="epk-pending-actions">
            <button
              class="btn-epk-publish"
              :disabled="epk.publishing.value"
              @click="epk.makeLive(pendingVersion)"
            >{{ epk.publishing.value ? $t('dashboard.epk.publishing') : $t('dashboard.epk.publish') }}</button>
            <button
              class="btn-epk-discard"
              :disabled="epk.deleting.value"
              @click="epk.remove(pendingVersion)"
            >{{ $t('dashboard.epk.discard') }}</button>
          </div>
        </div>
        <div v-else class="epk-no-pending">
          {{ $t('dashboard.epk.noPendingPrefix') }} <RouterLink :to="adminUrl('band-profile')" style="color:var(--c-c0c0c0);">{{ $t('dashboard.epk.noPendingLink') }}</RouterLink> {{ $t('dashboard.epk.noPendingSuffix') }}
        </div>
      </div>

      <EpkVersionHistory
        :open="epk.open.value"
        :versions="epk.versions.value"
        :loading="epk.loading.value"
        :error="epk.error.value"
        :publishing="epk.publishing.value"
        :deleting="epk.deleting.value"
        @close="epk.open.value = false"
        @make-live="epk.makeLive"
        @remove="epk.remove"
      />

      <!-- The assistant's inbox, at a glance -->
      <div class="mt-8"><AssistantWidget /></div>

      <!-- Group posts waiting for a check. The margin sits on the widget, which
           renders nothing while nothing waits, so no empty gap is left. -->
      <PromotionWidget class="mt-8" />

      <!-- Career level widget -->
      <div class="mt-8" v-if="profileQ.data.value">
        <div class="readiness-title mb-2">{{ $t('dashboard.career.title') }}</div>
        <CareerLevelWidget
          :profile="profileQ.data.value"
          :concerts="concertsQ.data.value ?? []"
          :releases="releasesQ.data.value ?? []"
          :press-count="pressQ.data.value?.length ?? 0"
          :posts-count="postsQ.data.value?.data?.length ?? 0"
          :music-videos-count="countOfficialMusicVideos(videosQ.data.value ?? [])"
          :members-count="profileQ.data.value.members?.length ?? 0"
          :tech-rider-active="hasTechRiderActive"
          :epk-published="!!publishedVersion"
          @update:level="handleLevelUpdate"
        />
      </div>

      <!-- Enhance level widget -->
      <div class="readiness-widget" v-if="pressQ.data.value?.length">
        <div class="readiness-header">
          <div>
            <div class="readiness-title">{{ $t('dashboard.enhance.title') }}</div>
            <div class="readiness-sub">{{ $t('dashboard.enhance.subtitle') }}</div>
          </div>
          <div class="score-ring">
            <svg viewBox="0 0 40 40" class="ring-svg">
              <circle cx="20" cy="20" r="16" fill="none" style="stroke: var(--c-222222)" stroke-width="4" />
              <circle
                cx="20" cy="20" r="16" fill="none"
                :style="{ stroke: avgEnhanceScore >= 70 ? 'var(--c-34d399)' : avgEnhanceScore >= 40 ? 'var(--c-fbbf24)' : 'var(--c-f87171)' }"
                stroke-width="4"
                stroke-linecap="round"
                :stroke-dasharray="`${avgEnhanceScore} 100`"
                stroke-dashoffset="25"
                transform="rotate(-90 20 20)"
              />
            </svg>
            <span class="ring-pct" :style="avgEnhanceScore >= 70 ? 'color:var(--c-34d399)' : avgEnhanceScore >= 40 ? 'color:var(--c-fbbf24)' : 'color:var(--c-f87171)'">
              {{ avgEnhanceScore }}%
            </span>
          </div>
        </div>

        <div class="enhance-sub">{{ $t('dashboard.enhance.lowest') }}</div>
        <div class="enhance-list">
          <RouterLink
            v-for="{ pr, score: s } in enhancedPressItems"
            :key="pr.id"
            :to="adminUrl('press-releases')"
            class="enhance-item"
          >
            <div class="enhance-bar-wrap">
              <div
                class="enhance-bar"
                :style="`transform:scaleX(${(s / PR_MAX_SCORE).toFixed(3)});background:${s / PR_MAX_SCORE >= 0.7 ? 'var(--c-34d399)' : s / PR_MAX_SCORE >= 0.4 ? 'var(--c-fbbf24)' : 'var(--c-f87171)'}`"
              />
            </div>
            <span class="enhance-score">{{ s }}/{{ PR_MAX_SCORE }}</span>
            <span class="enhance-label">{{ pr.og_title ?? pr.url }}</span>
          </RouterLink>
        </div>
      </div>

      <div class="mt-8">
        <h2 class="text-xs font-semibold uppercase tracking-wider mb-3" style="color:var(--c-475569);">{{ $t('dashboard.quickActions.title') }}</h2>
        <div class="flex flex-wrap gap-2">
          <RouterLink :to="adminUrl('bands')" class="quick-btn">{{ $t('dashboard.quickActions.band') }}</RouterLink>
          <RouterLink :to="adminUrl('venues')" class="quick-btn">{{ $t('dashboard.quickActions.venue') }}</RouterLink>
          <RouterLink :to="adminUrl('concerts')" class="quick-btn">{{ $t('dashboard.quickActions.concert') }}</RouterLink>
          <RouterLink :to="adminUrl('posts')" class="quick-btn">{{ $t('dashboard.quickActions.post') }}</RouterLink>
          <RouterLink :to="adminUrl('releases')" class="quick-btn">{{ $t('dashboard.quickActions.release') }}</RouterLink>
          <RouterLink :to="adminUrl('tours')" class="quick-btn">{{ $t('dashboard.quickActions.tour') }}</RouterLink>
          <RouterLink :to="adminUrl('photos')" class="quick-btn">{{ $t('dashboard.quickActions.photo') }}</RouterLink>
          <RouterLink :to="adminUrl('clips')" class="quick-btn">{{ $t('dashboard.quickActions.video') }}</RouterLink>
        </div>
      </div>

      <section v-if="ticketStats" class="mt-8">
        <h2 class="text-lg font-semibold mb-3" style="color:var(--c-e2e8f0);">{{ $t('dashboard.tickets.title') }}</h2>
        <div class="stat-strip stat-strip--static">
          <div v-for="s in statCards" :key="s.label" class="stat-cell">
            <span class="stat-figure">{{ s.value }}</span>
            <span class="stat-label">{{ s.label }}</span>
          </div>
        </div>
      </section>
    </div>
  </AdminLayout>
</template>

<style scoped>
.page-sub { font-size: var(--fs-sm); color: var(--c-64748b); margin-top: 0.25rem; }

/* One strip of figures with hairline dividers instead of six equal boxes —
   the counts are one readout, so they share one container. The grid wraps to
   three per row on a phone; the dividers come from the gap colour showing
   through, which stays correct at every wrap point. */
.stat-strip {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 1px;
  background: var(--c-222222);
  border: 1px solid var(--c-222222);
  border-radius: var(--radius-card);
  overflow: hidden;
}
.stat-strip--static { grid-template-columns: repeat(4, minmax(0, 1fr)); }
.stat-cell {
  display: flex; flex-direction: column; gap: 0.25rem;
  padding: 1rem 1.25rem;
  background: var(--c-141414);
  text-decoration: none;
  transition: background 120ms;
}
a.stat-cell:hover { background: var(--c-1a1a1a); }
a.stat-cell:hover .stat-label { color: var(--c-e2e8f0); }
.stat-figure {
  font-size: var(--fs-2xl); font-weight: 700; line-height: 1;
  letter-spacing: var(--track-title); color: var(--c-e2e8f0);
  font-variant-numeric: tabular-nums lining-nums;
}
.stat-label { font-size: var(--fs-xs); font-weight: 500; color: var(--c-94a3b8); transition: color 120ms; }
@media (max-width: 767px) {
  .stat-strip { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .stat-strip--static { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .stat-cell { padding: 0.875rem 1rem; }
}
.quick-btn {
  padding: 0.375rem 0.875rem; border-radius: 0.5rem; font-size: var(--fs-sm);
  font-weight: 500; text-decoration: none; color: var(--c-d0d0d0);
  background: var(--c-2a2a2a); border: 1px solid var(--c-444444);
  transition: background 120ms;
}
.quick-btn:hover { background: var(--c-333333); }

/* EPK widget */
.epk-header-actions { display: flex; gap: 0.4rem; align-items: center; }
.epk-create-link {
  background: transparent; cursor: pointer; font-family: inherit; line-height: inherit;
  font-size: var(--fs-xs); color: var(--c-c0c0c0); text-decoration: none;
  white-space: nowrap; padding: 0.3rem 0.75rem;
  border: 1px solid var(--c-333333); border-radius: 0.375rem;
  transition: background 100ms;
}
.epk-create-link:hover { background: var(--c-2a2a2a); }

.epk-pending {
  display: flex; align-items: center; gap: 0.75rem; flex-wrap: wrap;
  padding: 0.625rem 0.75rem; background: var(--c-111111); border: 1px solid var(--c-333333);
  border-radius: 0.5rem;
}
.epk-pending-badge {
  font-size: var(--fs-2xs); font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em;
  padding: 0.2rem 0.5rem; border-radius: 9999px; background: var(--c-1a1740); color: var(--c-fbbf24);
  flex-shrink: 0;
}
.epk-pending-meta { display: flex; align-items: center; gap: 0.5rem; flex: 1; min-width: 12rem; }
.epk-version-num { font-size: var(--fs-base); font-weight: 700; color: var(--c-d0d0d0); }
.epk-pending-date { font-size: var(--fs-xs); color: var(--c-475569); }
.epk-pending-reason { font-size: var(--fs-xs); color: var(--c-94a3b8); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.epk-pending-actions { display: flex; gap: 0.5rem; flex-shrink: 0; }

.btn-epk-publish {
  padding: 0.3rem 0.875rem; border-radius: 0.375rem; font-size: var(--fs-xs); font-weight: 600;
  cursor: pointer; background: var(--c-14532d); border: 1px solid var(--c-15803d); color: var(--c-34d399);
  transition: background 100ms;
}
.btn-epk-publish:hover:not(:disabled) { background: var(--c-166534); }
.btn-epk-publish:disabled { opacity: 0.5; cursor: default; }

.btn-epk-discard {
  padding: 0.3rem 0.875rem; border-radius: 0.375rem; font-size: var(--fs-xs); font-weight: 600;
  cursor: pointer; background: transparent; border: 1px solid var(--c-7f1d1d); color: var(--c-f87171);
  transition: background 100ms;
}
.btn-epk-discard:hover:not(:disabled) { background: var(--c-450a0a); }
.btn-epk-discard:disabled { opacity: 0.5; cursor: default; }

.epk-no-pending { font-size: var(--fs-sm); color: var(--c-475569); }

/* Career level section heading */
.readiness-title { font-size: var(--fs-base); font-weight: 700; color: var(--c-e2e8f0); }

/* Shared widget shell (used by EPK versions + enhance level) */
.readiness-widget {
  margin-top: 2rem; background: var(--c-141414); border: 1px solid var(--c-222222);
  border-radius: var(--radius-card); padding: 1.25rem 1.5rem;
}
.readiness-header {
  display: flex; align-items: center; justify-content: space-between; gap: 0.75rem 1rem;
  flex-wrap: wrap; margin-bottom: 1.25rem;
}
.readiness-sub { font-size: var(--fs-xs); color: var(--c-475569); margin-top: 0.125rem; }
.score-ring { position: relative; width: 3.5rem; height: 3.5rem; flex-shrink: 0; }
.ring-svg   { width: 100%; height: 100%; }
.ring-pct   {
  position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;
  font-size: var(--fs-2xs); font-weight: 700;
}

/* Enhance level widget */
.enhance-sub { font-size: var(--fs-xs); color: var(--c-475569); margin-bottom: 0.625rem; }
.enhance-list { display: flex; flex-direction: column; gap: 0.375rem; }
.enhance-item {
  display: flex; align-items: center; gap: 0.75rem; padding: 0.375rem 0.5rem;
  border-radius: 0.375rem; text-decoration: none; transition: background 100ms;
}
.enhance-item:hover { background: var(--c-1a1a1a); }
.enhance-bar-wrap { width: 5rem; height: 4px; background: var(--c-222222); border-radius: 9999px; flex-shrink: 0; overflow: hidden; }
.enhance-bar { width: 100%; height: 100%; border-radius: 9999px; transform-origin: left; transition: transform 400ms cubic-bezier(0.2, 0, 0, 1); }
.enhance-score { font-size: var(--fs-2xs); font-weight: 700; color: var(--c-475569); width: 2.5rem; flex-shrink: 0; }
.enhance-label {
  font-size: var(--fs-sm); color: var(--c-94a3b8); min-width: 0; overflow: hidden;
  text-overflow: ellipsis; white-space: nowrap;
}
</style>
