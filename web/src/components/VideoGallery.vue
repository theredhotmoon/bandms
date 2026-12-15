<script setup lang="ts">
import { ref, nextTick, onMounted } from 'vue'
import { useShowMore } from '@/lib/showMore'
import ShowMoreButton from './ShowMoreButton.vue'
import type { GalleryVideo } from '@/lib/videoGallery'

const props = defineProps<{
  videos: readonly GalleryVideo[]
  closeLabel: string
  watchLabel: string
  /**
   * Website Modules → Videos → Items per page; null shows everything. The
   * Releases page passes none, and shows every music video.
   */
  perPage?: number | null
  /** Site-wide "Show more" label (the `site` module's copy). */
  showMoreLabel: string
  /**
   * One video fills the row instead of a third of it (Videos and Music),
   * as one linked album does on the pages that link it.
   */
  fillSingle?: boolean
}>()

const { heldBack, hasMore, showMore } = useShowMore(() => props.videos, () => props.perPage)

/**
 * Grid and lightbox live in one island rather than two.
 *
 * The grid needs to tell the lightbox *which* video, and cross-island messaging
 * would mean a store for something that never leaves this section. The
 * availability calendar uses a store because its trigger is static Astro markup;
 * here the triggers are Vue already.
 */
const playing = ref<GalleryVideo | null>(null)
const panel = ref<HTMLElement | null>(null)

function open(video: GalleryVideo) {
  // No embed URL means we could not parse the link — send them to the source
  // rather than opening an empty frame.
  if (!video.embedUrl) {
    window.open(video.watchUrl, '_blank', 'noopener')
    return
  }
  playing.value = video
  document.body.style.overflow = 'hidden'
  void nextTick(() => panel.value?.focus())
}

function close() {
  playing.value = null
  document.body.style.overflow = ''
}

/**
 * Astro server-renders this island, and @astrojs/vue's renderToString discards
 * teleported content — leaving a hydration anchor with no target, which Vue then
 * fails to patch ("Cannot read properties of null"). Survivable while this is the
 * only teleporting island on its page; fatal the moment a second one lands. Same
 * gate as ModalShell.
 */
const mounted = ref(false)
onMounted(() => {
  mounted.value = true
})
</script>

<template>
  <div id="video-grid" :class="['vg', { 'vg--single': fillSingle && videos.length === 1 }]">
    <article v-for="(video, i) in videos" :data-more-hidden="heldBack(i)" :key="video.id" class="vg-card"
             :data-source="video.fanLabel ? 'fan' : 'official'" data-testid="video-card">
    <button type="button" class="vg-open" @click="open(video)">
      <span class="vg-thumb">
        <img v-if="video.thumb" :src="video.thumb" :alt="video.title" loading="lazy" />
        <span v-else class="vg-thumb-fallback" aria-hidden="true" />
        <span class="vg-play" aria-hidden="true">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="var(--color-on-accent)">
            <path d="M8 5.5l11 6.5-11 6.5z" />
          </svg>
        </span>
        <span v-if="video.duration" class="vg-dur">{{ video.duration }}</span>
        <span v-if="video.fanLabel" class="vg-fan" data-testid="video-fan-label">{{ video.fanLabel }}</span>
      </span>
      <span class="vg-body">
        <span v-if="video.kind" class="vg-kind">{{ video.kind }}</span>
        <span class="vg-title">{{ video.title }}</span>
        <span v-if="video.meta" class="vg-meta">{{ video.meta }}</span>
      </span>
    </button>
    <p v-if="video.credit" class="vg-credit" data-testid="video-credit">
      <a v-if="video.credit.href" :href="video.credit.href" target="_blank" rel="noopener noreferrer">{{ video.credit.text }} ↗</a>
      <span v-else>{{ video.credit.text }}</span>
    </p>
    </article>
  </div>
  <ShowMoreButton v-if="hasMore" list="video-grid" :label="showMoreLabel" @click="showMore" />

  <Teleport v-if="mounted" to="body">
    <div
      v-if="playing"
      class="vg-scrim"
      role="dialog"
      aria-modal="true"
      :aria-label="playing.title"
      @click.self="close"
    >
      <div ref="panel" class="vg-panel" tabindex="-1" @keydown.esc="close">
        <div class="vg-panel-head">
          <span class="vg-panel-title">{{ playing.title }}</span>
          <button type="button" class="vg-close" :aria-label="closeLabel" @click="close">✕</button>
        </div>
        <div class="vg-frame">
          <iframe
            :src="playing.embedUrl!"
            :title="playing.title"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowfullscreen
            loading="lazy"
          />
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.vg {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 24px;
}
/* Doubled class: outranks the breakpoints' column counts below. The
   thumbnail keeps its 16:9, capped in height on a wide screen. */
.vg.vg--single { grid-template-columns: 1fr; }
/* width: 100% — the thumb sits in block flow (inside the <button>), where an
   auto-width 16:9 box capped by max-height narrows itself to keep its ratio,
   leaving the card two-thirds filled. The album and gallery covers are flex
   items, stretched to full width, and need no such rule. */
.vg--single .vg-thumb { width: 100%; max-height: 520px; }

.vg-card {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  border: var(--border-width-card) solid var(--color-border);
  background: var(--color-surface);
  color: var(--color-body);
}
.vg-open {
  all: unset;
  box-sizing: border-box;
  display: block;
  cursor: pointer;
}
.vg-open:focus-visible { outline: 3px solid var(--color-accent); outline-offset: 2px; }

.vg-thumb {
  position: relative;
  display: block;
  aspect-ratio: 16 / 9;
  border-bottom: var(--border-width-card) solid var(--color-border);
  background: var(--color-inverse);
  overflow: hidden;
}
.vg-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
.vg-thumb-fallback {
  display: block;
  width: 100%;
  height: 100%;
  background-image: repeating-linear-gradient(
    45deg,
    color-mix(in oklab, var(--color-ink) 92%, white) 0 9px,
    color-mix(in oklab, var(--color-ink) 84%, white) 9px 18px
  );
}

.vg-play {
  position: absolute;
  inset: 0;
  margin: auto;
  width: 56px;
  height: 56px;
  border-radius: var(--radius-pill);
  background: var(--color-accent);
  display: grid;
  place-items: center;
  box-shadow: 4px 4px 0 var(--color-ink);
}

.vg-dur {
  position: absolute;
  bottom: 10px;
  right: 10px;
  background: var(--color-inverse);
  color: var(--color-on-inverse);
  font: 700 12px/1 ui-monospace, Menlo, monospace;
  letter-spacing: .04em;
  padding: 5px 8px;
}

.vg-body { display: block; padding: 14px 16px 16px; }

/* A fan's footage: a label on the frame, and the channel credited below. */
.vg-fan {
  position: absolute;
  top: 10px;
  left: 10px;
  background: var(--color-page);
  color: var(--color-ink);
  border: 2px solid var(--color-border);
  font: 800 11px/1 var(--font-body);
  letter-spacing: .1em;
  text-transform: uppercase;
  padding: 5px 8px;
}
.vg-credit {
  margin: auto 0 0;
  padding: 0 16px 14px;
  font: 600 13px/1.3 var(--font-body);
  color: var(--color-muted);
}
.vg-credit a { color: var(--color-accent); text-decoration: none; }
.vg-credit a:hover { text-decoration: underline; }
.vg-credit a:focus-visible { outline: 3px solid var(--color-accent); outline-offset: 2px; }

.vg-kind {
  display: block;
  font: 800 11px/1 var(--font-body);
  letter-spacing: .12em;
  text-transform: uppercase;
  color: var(--color-accent);
}

.vg-title {
  display: block;
  margin: 9px 0 10px;
  font-family: var(--font-display);
  font-weight: var(--display-weight);
  font-size: 24px;
  line-height: 1.02;
  letter-spacing: var(--display-tracking);
  text-transform: var(--display-transform);
}

.vg-meta { display: block; font: 600 13px/1 var(--font-body); color: var(--color-subtle); }

/* ── Lightbox ─────────────────────────────────────────────────────────────── */

.vg-scrim {
  position: fixed;
  inset: 0;
  z-index: 220;
  background: color-mix(in oklab, var(--color-ink) 88%, transparent);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 40px 20px;
}

.vg-panel {
  width: 1000px;
  max-width: 100%;
  background: var(--color-page);
  border: 5px solid var(--color-border);
  box-shadow: 14px 14px 0 var(--color-accent);
  outline: none;
}

.vg-panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  background: var(--color-inverse);
  color: var(--color-on-inverse);
  padding: 14px 22px;
}
.vg-panel-title {
  font-family: var(--font-display);
  font-weight: var(--display-weight);
  font-size: 22px;
  line-height: 1;
  letter-spacing: var(--display-tracking);
  text-transform: var(--display-transform);
}
.vg-close {
  width: 36px;
  height: 36px;
  flex: none;
  border: 2px solid var(--color-on-inverse);
  border-radius: var(--radius-pill);
  background: transparent;
  color: var(--color-on-inverse);
  cursor: pointer;
}

.vg-frame { aspect-ratio: 16 / 9; background: var(--color-inverse); }
.vg-frame iframe { width: 100%; height: 100%; border: 0; display: block; }

@media (max-width: 1100px) {
  .vg { grid-template-columns: repeat(2, 1fr); }
}
@media (max-width: 700px) {
  .vg { grid-template-columns: 1fr; }
  .vg-title { font-size: 20px; }
  .vg-scrim { padding: 12px; }
}
</style>
