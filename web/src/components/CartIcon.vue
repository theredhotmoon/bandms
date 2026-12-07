<script setup lang="ts">
import { useStore } from '@nanostores/vue'
import { cartCount, cartOpen } from '@/stores/cart'

defineProps<{ label: string }>()

const count = useStore(cartCount)
</script>

<template>
  <button
    type="button"
    data-testid="cart-icon"
    class="relative flex items-center justify-center w-9 h-9 rounded-card text-muted hover:text-body hover:bg-surface-2 transition-colors"
    :aria-label="label"
    @click="cartOpen.set(true)"
  >
    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M6 2 3 6v14a2 2 0 002 2h14a2 2 0 002-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 01-8 0"/>
    </svg>
    <span
      v-if="count > 0"
      class="absolute -top-1 -right-1 min-w-4 h-4 rounded-pill bg-accent text-on-accent text-[10px] font-bold flex items-center justify-center px-0.5"
    >
      {{ count }}
    </span>
  </button>
</template>
