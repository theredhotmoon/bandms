<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import ModalShell from './ModalShell.vue'
import { useModalTrigger } from '@/composables/useModalTrigger'
import { layoutRow, type NewsTag } from '@/lib/tagRow'

/**
 * The News tag filter, on one line beside the search box.
 *
 * `tags` arrive most recently used first (tagRow.ts). The row shows as many
 * as fit and puts the rest behind "All tags (n)", a modal listing every tag;
 * the active tag is swapped into the row when it would not have fitted, so
 * the filter in force is always on screen. Under 768px the row gives way to a
 * single "Tags" button that opens the same modal.
 *
 * How many fit is measured, not guessed: chip widths depend on the theme's
 * font and on each locale's tag names. Every chip is rendered once in a
 * hidden track for that, and the track is re-measured when it resizes —
 * the web font usually lands after mount and widens every chip.
 */
const props = defineProps<{
  tags: NewsTag[]
  copy: { all: string; allTags: string; tagsButton: string; allTagsTitle: string; close: string }
}>()

/** The active tag's slug; 'all' for none. */
const model = defineModel<string>({ required: true })

/** Space between chips, px — the CSS gap below. */
const GAP = 10

const root = ref<HTMLElement | null>(null)
const bar = ref<HTMLElement | null>(null)
const measureTrack = ref<HTMLElement | null>(null)

/** The measured chips, px; null until measured, when every tag renders (clipped). */
const sizes = ref<{ tags: number[]; room: number; more: number } | null>(null)

function measure() {
  const barEl = bar.value
  const track = measureTrack.value
  if (!barEl || !track) return
  const width = (sel: string) => track.querySelector<HTMLElement>(sel)?.getBoundingClientRect().width ?? 0
  sizes.value = {
    tags: [...track.querySelectorAll<HTMLElement>('[data-measure-tag]')].map(el => el.getBoundingClientRect().width),
    room: barEl.clientWidth - width('[data-measure-all]') - GAP,
    more: width('[data-measure-more]'),
  }
}

// Laid out again whenever the active tag changes, not only on resize: which
// tag is swapped in decides how many others still fit beside it.
const layout = computed(() => {
  const m = sizes.value
  if (!m) return { shown: props.tags, more: false }
  const active = props.tags.findIndex(t => t.slug === model.value)
  const row = layoutRow(m.tags, m.room, m.more, GAP, active)
  return { shown: row.shown.map(i => props.tags[i]), more: row.more }
})
const shown = computed(() => layout.value.shown)
const hiddenCount = computed(() => props.tags.length - shown.value.length)
const activeTag = computed(() => props.tags.find(t => t.slug === model.value) ?? null)
/** No room for any tag, and the active one is hidden: the button carries its name. */
const moreCarriesActive = computed(() => shown.value.length === 0 && activeTag.value !== null)

const { isOpen, close } = useModalTrigger('data-open-news-tags')

/**
 * Picking a tag closes the list and puts focus on that tag's chip in the row
 * (or, with no room for it, on the button that now carries its name) — not on
 * <body>, which would send a keyboard user back to the top of the page.
 */
async function pick(slug: string) {
  model.value = slug
  close()
  await nextTick()
  // The first of these that is rendered: the row is display:none on phones.
  const target = [...(root.value?.querySelectorAll<HTMLElement>('.tb-row .nf-tag-btn.active, .tb-row .tb-more, .tb-phone') ?? [])]
    .find(el => el.offsetParent !== null)
  target?.focus()
}

let observer: ResizeObserver | null = null
onMounted(() => {
  observer = new ResizeObserver(() => measure())
  if (bar.value) observer.observe(bar.value)
  if (measureTrack.value) observer.observe(measureTrack.value)
  measure()
})
onBeforeUnmount(() => observer?.disconnect())
watch(() => props.tags, () => nextTick(measure))
</script>

<template>
  <div ref="root" class="tb-root">
    <div ref="bar" class="tb-row" data-testid="news-tag-row">
      <button
        class="nf-tag-btn tb-chip"
        :class="{ active: model === 'all' }"
        type="button"
        @click="model = 'all'"
      >{{ copy.all }}</button>
      <button
        v-for="t in shown"
        :key="t.slug"
        class="nf-tag-btn tb-chip"
        :class="{ active: model === t.slug }"
        type="button"
        @click="model = t.slug"
      >{{ t.name }}</button>
      <button
        v-if="layout.more"
        class="tb-chip tb-more"
        :class="{ active: moreCarriesActive }"
        type="button"
        data-open-news-tags
        data-testid="all-tags"
        aria-haspopup="dialog"
        :title="moreCarriesActive ? activeTag!.name : undefined"
      >{{ moreCarriesActive ? activeTag!.name : `${copy.allTags} (${hiddenCount})` }}</button>
    </div>

    <!-- Phones: the row gives way to one button. -->
    <button
      class="tb-chip tb-phone"
      :class="{ active: activeTag !== null }"
      type="button"
      data-open-news-tags
      data-testid="tags-button"
      aria-haspopup="dialog"
    >{{ activeTag?.name ?? copy.tagsButton }}</button>

    <!-- Widths only: never seen, never read out, never clicked. -->
    <div ref="measureTrack" class="tb-measure" aria-hidden="true">
      <span class="tb-chip" data-measure-all>{{ copy.all }}</span>
      <span v-for="t in tags" :key="t.slug" class="tb-chip" data-measure-tag>{{ t.name }}</span>
      <span class="tb-chip tb-more" data-measure-more>{{ copy.allTags }} ({{ tags.length }})</span>
    </div>

    <ModalShell :open="isOpen" :title="copy.allTagsTitle" :close-label="copy.close" :width="640" @close="close">
      <div class="tb-all">
        <button
          class="nf-tag-btn tb-chip"
          :class="{ active: model === 'all' }"
          type="button"
          data-testid="all-tags-chip"
          @click="pick('all')"
        >{{ copy.all }}</button>
        <button
          v-for="t in tags"
          :key="t.slug"
          class="nf-tag-btn tb-chip"
          :class="{ active: model === t.slug }"
          type="button"
          data-testid="all-tags-chip"
          @click="pick(t.slug)"
        >{{ t.name }}</button>
      </div>
    </ModalShell>
  </div>
</template>

<style scoped>
/* overflow: the hidden measuring track is as wide as every tag together, and
   must not widen the page. */
.tb-root {
  position: relative;
  min-width: 0;
  overflow: hidden;
}
.tb-row {
  display: flex;
  align-items: center;
  gap: 10px; /* GAP in the script */
  flex-wrap: nowrap;
  overflow: hidden;
}
.tb-chip {
  flex-shrink: 0;
  white-space: nowrap;
  background: transparent;
  color: var(--color-ink);
  border: 3px solid var(--color-ink);
  font-family: var(--font-display);
  font-size: 16px;
  line-height: 1;
  text-transform: uppercase;
  padding: 9px 15px;
  cursor: pointer;
  transition: background .12s, color .12s;
}
.tb-chip.active,
.tb-chip:hover {
  background: var(--color-ink);
  color: var(--color-page);
}
/* Drawn inside the chip: the row clips its overflow (that is how it stays on
   one line), so an outline drawn outside the border lost its top and bottom. */
.tb-chip:focus-visible {
  outline: 3px solid var(--color-accent);
  outline-offset: -6px;
}
/* The way to the rest reads as a different kind of control from a tag. It
   is the one chip allowed to shrink: carrying a long active tag's name with
   no room for it, it ellipsizes rather than leaving the row. */
.tb-more {
  border-style: dashed;
  flex-shrink: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}
.tb-more.active { border-style: solid; }
.tb-measure {
  position: absolute;
  top: 0;
  left: 0;
  display: flex;
  visibility: hidden;
  pointer-events: none;
  white-space: nowrap;
}
.tb-phone { display: none; }
.tb-all {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}
.tb-all .tb-chip { flex-shrink: 1; white-space: normal; text-align: left; }

@media (max-width: 768px) {
  .tb-row { display: none; }
  .tb-phone {
    display: block;
    max-width: 40vw;
    overflow: hidden;
    text-overflow: ellipsis;
    padding-block: 13px;
  }
}
</style>
