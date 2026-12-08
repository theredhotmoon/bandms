<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useId, watch } from 'vue'
import { fmtDateShort, postSlug } from '@/lib/i18n'
import { isoDay } from '@/lib/postDates'
import { fetchPostBatch } from '@/lib/postFeed'
import type { Locale } from '@/types/shared'
import type { PostSummary } from '@/types/post'

/**
 * The News search box and its live results.
 *
 * Typing lists the best matches under the box and leaves the grid alone. A
 * result opens its post; Enter (nothing highlighted) or "Find more posts"
 * hands the term to the grid through `apply`. Clearing the box applies '' so
 * the grid never stays filtered by text that is no longer there.
 *
 * An ARIA combobox: focus stays in the input, ArrowUp/Down move
 * aria-activedescendant through the options, Escape closes.
 */
const props = defineProps<{
  lang: Locale
  /** The grid's active tag — the results are searched within it. */
  tagId: number | null
  builtAt: string
  postHrefBase: string
  accent: string
  copy: { searchPlaceholder: string; searchLabel: string; noMatch: string; findMorePosts: string }
  /** Shown when the search itself failed — the site-wide list-load error. */
  errorLabel: string
}>()

const emit = defineEmits<{ apply: [term: string] }>()

/** How many matches the list shows. The grid is where the rest are. */
const LIVE_LIMIT = 10

const q = ref('')
const results = ref<PostSummary[]>([])
/** What `results` answer: a search for this text within this tag. */
const resultsFor = ref<{ term: string; tagId: number | null } | null>(null)
const open = ref(false)
/** Index of the highlighted option; -1 while the input itself is "selected". */
const active = ref(-1)
/** A search is waiting out the pause in typing, or on its way. */
const pending = ref(false)
const failed = ref(false)

/**
 * The rows on screen answer the text in the box and the tag in force, and no
 * newer answer is coming. Only then may the keyboard pick one: otherwise
 * ArrowDown searches and Enter hands the text to the grid, so neither can
 * open a post the current text and tag would not have listed.
 */
const fresh = computed(() =>
  !pending.value
  && resultsFor.value !== null
  && resultsFor.value.term === q.value.trim()
  && resultsFor.value.tagId === props.tagId)

const uid = useId()
const listId = `${uid}-list`
const optionId = (i: number) => `${uid}-opt-${i}`
const activeId = computed(() => open.value && active.value >= 0 ? optionId(active.value) : undefined)

/**
 * The persistent live region's text. It is in the page from the start and
 * only its text changes: a region inserted already filled is not announced
 * by most screen readers.
 */
const status = computed(() => {
  if (!open.value || pending.value) return ''
  if (failed.value) return props.errorLabel
  return results.value.length === 0 ? props.copy.noMatch : ''
})

const href = (p: PostSummary) => `${props.postHrefBase}/${postSlug(p, props.lang)}`

// A request superseded by newer typing — or by the list closing — is dropped
// when it lands, so a slow answer can never reopen the list or overwrite a
// newer one.
let request = 0
let controller: AbortController | null = null
let timer: ReturnType<typeof setTimeout> | undefined

async function search(term: string) {
  clearTimeout(timer)
  const mine = ++request
  controller?.abort()
  controller = new AbortController()
  const tagId = props.tagId
  pending.value = true
  try {
    const batch = await fetchPostBatch('', {
      lang: props.lang,
      limit: LIVE_LIMIT,
      tagId,
      search: term,
      builtAt: props.builtAt,
    }, { signal: controller.signal })
    if (mine !== request) return
    results.value = batch.posts
    resultsFor.value = { term, tagId }
    failed.value = false
    active.value = -1
    open.value = true
  } catch {
    if (mine !== request) return
    // Say so, and keep "Find more posts": the grid may still get through.
    results.value = []
    resultsFor.value = null
    failed.value = true
    active.value = -1
    open.value = true
  } finally {
    if (mine === request) pending.value = false
  }
}

function close() {
  request++
  controller?.abort()
  clearTimeout(timer)
  open.value = false
  active.value = -1
  pending.value = false
}

watch(q, (value) => {
  clearTimeout(timer)
  // The highlighted row belongs to the previous text: Enter must now search
  // what is typed, not open a result the new text may not even match.
  active.value = -1
  const term = value.trim()
  if (term === '') {
    close()
    results.value = []
    resultsFor.value = null
    emit('apply', '')
    return
  }
  pending.value = true
  timer = setTimeout(() => void search(term), 300)
})

// Another tag: the rows are the old tag's answer. Dropped even while the list
// is closed — clicking a tag chip takes focus from the box, which closes it —
// so they can never come back under the new tag.
watch(() => props.tagId, () => {
  const wasOpen = open.value
  results.value = []
  resultsFor.value = null
  active.value = -1
  const term = q.value.trim()
  if (wasOpen && term !== '') void search(term)
})

/** Hands the box's text — as typed now, not as last debounced — to the grid. */
function apply() {
  close()
  emit('apply', q.value.trim())
}

function onKeydown(e: KeyboardEvent) {
  const count = results.value.length
  switch (e.key) {
    case 'ArrowDown': {
      const term = q.value.trim()
      if (!fresh.value) {
        // Rows from older text or another tag: ask again rather than show them.
        if (term === '') return
        e.preventDefault()
        void search(term)
        return
      }
      if (!count) return
      e.preventDefault()
      open.value = true
      active.value = Math.min(active.value + 1, count - 1)
      break
    }
    case 'ArrowUp':
      if (!open.value) return
      e.preventDefault()
      active.value = Math.max(active.value - 1, -1)
      break
    case 'Enter':
      // Confirming a character in an input method (CJK, some phone keyboards)
      // is not a search.
      if (e.isComposing) return
      e.preventDefault()
      if (open.value && active.value >= 0 && fresh.value) window.location.assign(href(results.value[active.value]))
      else apply()
      break
    case 'Escape':
      // Without preventDefault a search input also clears itself on Escape,
      // which would drop the grid's search along with the list.
      if (!open.value) return
      e.preventDefault()
      close()
      break
  }
}

// Focus leaving the box (Tab, a click elsewhere) closes the list. Clicks
// inside the panel keep focus in the input — see @mousedown.prevent below.
const wrap = ref<HTMLElement | null>(null)
function onFocusout(e: FocusEvent) {
  if (!wrap.value?.contains(e.relatedTarget as Node | null)) close()
}

onBeforeUnmount(() => { clearTimeout(timer); controller?.abort() })
</script>

<template>
  <div ref="wrap" class="nf-search-wrap" @focusout="onFocusout">
    <svg class="nf-search-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" :stroke="accent" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <circle cx="11" cy="11" r="7"/><path d="M16.5 16.5L21 21"/>
    </svg>
    <input
      v-model="q"
      class="nf-search"
      type="search"
      role="combobox"
      autocomplete="off"
      aria-autocomplete="list"
      :aria-expanded="open"
      :aria-controls="listId"
      :aria-activedescendant="activeId"
      :placeholder="copy.searchPlaceholder"
      :aria-label="copy.searchLabel"
      @keydown="onKeydown"
    />

    <p class="ls-sr" role="status" data-testid="live-search-status">{{ status }}</p>

    <div v-if="open" class="ls-panel" data-testid="live-search" @mousedown.prevent>
      <!-- Rendered while open even when empty, so aria-controls always points
           at something; the visible messages below are read out through the
           live region above instead. -->
      <ul
        :id="listId"
        role="listbox"
        :aria-label="copy.searchLabel"
        class="ls-list"
        :class="{ 'ls-list--stale': pending }"
        @mouseleave="active = -1"
      >
        <li v-for="(p, i) in results" :key="p.id" role="presentation">
          <a
            :id="optionId(i)"
            role="option"
            :aria-selected="i === active"
            :href="href(p)"
            tabindex="-1"
            class="ls-option"
            @mouseenter="active = i"
          >
            <span class="ls-thumb" aria-hidden="true">
              <img v-if="p.image" :src="p.image" alt="" loading="lazy" />
            </span>
            <span class="ls-text">
              <span class="ls-title">{{ p.title }}</span>
              <time class="ls-date" :datetime="isoDay(p.published_at ?? p.created_at)">{{ fmtDateShort(p.published_at ?? p.created_at, lang) }}</time>
            </span>
          </a>
        </li>
      </ul>
      <p v-if="failed" class="ls-empty" aria-hidden="true" data-testid="live-search-error">{{ errorLabel }}</p>
      <p v-else-if="!results.length" class="ls-empty" aria-hidden="true" data-testid="live-search-empty">{{ copy.noMatch }}</p>
      <button
        v-if="results.length || failed"
        type="button"
        class="ls-more"
        data-testid="live-search-more"
        @click="apply"
      >
        {{ copy.findMorePosts }}
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true">
          <path d="M5 12h14M13 6l6 6-6 6"/>
        </svg>
      </button>
    </div>
  </div>
</template>

<style scoped>
/* Read out, never seen. Local rather than Tailwind's sr-only: that utility
   is only emitted into the stylesheets of pages that use it in markup Tailwind
   scans first, and the News page's CSS did not carry it. */
.ls-sr {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
}
.nf-search-wrap {
  position: relative;
}
.nf-search-icon {
  position: absolute;
  left: 14px;
  top: 50%;
  transform: translateY(-50%);
  pointer-events: none;
}
.nf-search {
  width: 100%;
  box-sizing: border-box;
  border: 3px solid var(--color-ink);
  padding: 13px 16px 13px 44px;
  font: 600 15px/1 var(--font-body);
  outline: none;
  background: var(--color-surface);
  color: var(--color-ink);
}
.nf-search:focus-visible {
  box-shadow: v-bind("'4px 4px 0 ' + accent");
}
.nf-search::-webkit-search-cancel-button { cursor: pointer; }

/* The list hangs off the box's right edge, wider than the box itself, so a
   long title gets two readable lines rather than four squeezed ones. */
.ls-panel {
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  width: max(100%, 440px);
  max-width: calc(100vw - 2 * var(--page-gutter));
  z-index: 20;
  border: 3px solid var(--color-ink);
  background: var(--color-surface);
  box-shadow: v-bind("'8px 8px 0 ' + accent");
  box-sizing: border-box;
}
.ls-list {
  list-style: none;
  margin: 0;
  padding: 0;
  max-height: min(60vh, 520px);
  overflow-y: auto;
  transition: opacity .15s;
}
/* A newer answer is on its way: the rows are the previous one. */
.ls-list--stale { opacity: .45; }
.ls-option {
  display: grid;
  grid-template-columns: 52px minmax(0, 1fr);
  gap: 12px;
  align-items: center;
  padding: 10px 14px;
  border-bottom: 2px solid var(--color-ink);
  color: var(--color-ink);
  text-decoration: none;
}
.ls-option[aria-selected='true'] {
  background: var(--color-ink);
  color: var(--color-page);
}
.ls-thumb {
  position: relative;
  width: 52px;
  height: 52px;
  overflow: hidden;
  border: 2px solid var(--color-ink);
  box-sizing: border-box;
  background: repeating-linear-gradient(
    45deg,
    var(--color-ink),
    var(--color-ink) 5px,
    var(--color-body) 5px,
    var(--color-body) 10px
  );
}
.ls-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.ls-text {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
}
.ls-title {
  font-family: var(--font-display);
  font-size: 17px;
  line-height: 1.05;
  text-transform: uppercase;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.ls-date {
  font: 700 11px/1 var(--font-body);
  letter-spacing: .06em;
  text-transform: uppercase;
  color: var(--color-subtle);
}
.ls-option[aria-selected='true'] .ls-date { color: inherit; }
.ls-empty {
  margin: 0;
  padding: 18px 16px;
  font: 600 14px/1.4 var(--font-body);
  color: var(--color-subtle);
}
.ls-more {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  padding: 13px 16px;
  border: 0;
  background: transparent;
  color: var(--color-ink);
  font-family: var(--font-display);
  font-size: 16px;
  line-height: 1;
  text-transform: uppercase;
  cursor: pointer;
}
.ls-more:hover,
.ls-more:focus-visible {
  background: var(--color-ink);
  color: var(--color-page);
}

/* Phones: the box is first in its row with the Tags button after it, so it no
   longer reaches the right edge — hanging the list off its right side pushed
   it past the left edge of the screen. It opens rightwards instead, across
   the full content width. */
@media (max-width: 768px) {
  .ls-panel {
    left: 0;
    right: auto;
    /* The controls row's content width (it is the size container) — not
       100vw, which counts a desktop scrollbar and overflowed by its width. */
    width: 100cqw;
    max-width: none;
  }
}
</style>
