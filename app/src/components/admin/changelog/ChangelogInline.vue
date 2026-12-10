<script setup lang="ts">
import type { InlinePart } from '@/utils/changelog'

// Element per part, never v-html: the parser already split the Markdown, and
// only http(s) links reach the `link` branch.
defineProps<{ parts: InlinePart[] }>()
</script>

<template>
  <template v-for="(p, i) in parts" :key="i">
    <strong v-if="p.kind === 'strong'" class="cl-strong">{{ p.text }}</strong>
    <em v-else-if="p.kind === 'em'">{{ p.text }}</em>
    <code v-else-if="p.kind === 'code'" class="cl-code">{{ p.text }}</code>
    <a v-else-if="p.kind === 'link'" :href="p.href" target="_blank" rel="noopener noreferrer" class="cl-link">{{ p.text }}</a>
    <template v-else>{{ p.text }}</template>
  </template>
</template>

<style scoped>
.cl-strong { color: var(--c-e2e8f0); font-weight: 600; }
.cl-code {
  font-family: var(--font-mono, ui-monospace, monospace);
  font-size: 0.9em;
  padding: 0.05em 0.3em;
  border-radius: 0.25rem;
  background: var(--c-1a1a1a);
}
.cl-link { color: var(--c-e2e8f0); text-decoration: underline; }
</style>
