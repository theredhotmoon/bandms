<script setup lang="ts">
import { computed, watch, onUnmounted } from 'vue'
import { useStore } from '@nanostores/vue'
import { cartItems, cartOpen, removeFromCart, updateQuantity, cartTotal, formatPrice } from '@/stores/cart'
import type { CheckoutPayload } from '@/lib/checkout'

/** Labels from the Merch module's copy — see lib/copy.ts cartCopy(). */
export interface CartCopy {
  title: string
  close: string
  /** '{name}' is the product. */
  decrease: string
  increase: string
  empty: string
  remove: string
  total: string
  checkout: string
  secureNote: string
  checkoutFailed: string
}

const props = defineProps<{ copy: CartCopy }>()

const open  = useStore(cartOpen)
const items = useStore(cartItems)

const itemList      = computed(() => Object.values(items.value))
const total         = computed(() => cartTotal(itemList.value))
const currency      = computed(() => itemList.value[0]?.price.currency ?? 'PLN')
const isEmpty       = computed(() => itemList.value.length === 0)
const formattedTotal = computed(() => formatPrice({ currency: currency.value, amount: total.value }))

function close() { cartOpen.set(false) }

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') close()
}

watch(open, (isOpen) => {
  if (typeof window === 'undefined') return
  if (isOpen) window.addEventListener('keydown', onKeydown)
  else window.removeEventListener('keydown', onKeydown)
})

onUnmounted(() => {
  if (typeof window !== 'undefined') window.removeEventListener('keydown', onKeydown)
})

async function checkout() {
  if (!itemList.value.length) return
  const payload: CheckoutPayload = {
    currency: currency.value,
    customer: { name: '', email: '', shipping_address: { line1: '', city: '', postal_code: '', country: 'PL' } },
    items: itemList.value.map(i => ({
      shop_item_id: i.shopItemId,
      shop_item_variant_id: i.variantId,
      quantity: i.quantity,
    })),
  }
  try {
    const res = await fetch('/api/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
    })
    const data = (await res.json().catch(() => ({}))) as { checkout_url?: string }
    // A refusal (a closed shop, a sold-out item) is an answer, not a network
    // error — it must still tell the fan, or Checkout silently does nothing.
    if (!res.ok || !data.checkout_url) throw new Error(`checkout ${res.status}`)
    window.location.href = data.checkout_url
  } catch {
    alert(props.copy.checkoutFailed)
  }
}
</script>

<template>
  <Transition name="drawer">
    <div v-if="open" class="fixed inset-0 z-50 flex justify-end">
      <!-- Backdrop -->
      <div class="absolute inset-0 bg-inverse/60" @click="close" />

      <!-- Panel -->
      <aside
        role="dialog"
        aria-modal="true"
        :aria-label="copy.title"
        class="relative z-10 flex h-full w-full max-w-sm flex-col bg-surface shadow-2xl"
      >
        <!-- Header -->
        <div class="flex items-center justify-between border-b border-border px-5 py-4">
          <h2 class="font-bold text-body">{{ copy.title }}</h2>
          <button type="button" class="text-muted hover:text-body transition-colors" :aria-label="copy.close" @click="close">
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>

        <!-- Items -->
        <div class="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          <p v-if="isEmpty" class="text-muted text-sm text-center mt-8">{{ copy.empty }}</p>
          <div v-for="item in itemList" :key="`${item.shopItemId}-${item.variantId}`" class="flex gap-3">
            <img v-if="item.photo" :src="item.photo" :alt="item.name" class="w-16 h-16 rounded-card object-cover bg-surface-2 flex-none" loading="lazy" />
            <div v-else class="w-16 h-16 rounded-card bg-surface-2 flex-none" />
            <div class="flex-1 min-w-0">
              <p class="text-sm font-medium text-body line-clamp-1">{{ item.name }}</p>
              <p v-if="item.variant" class="text-xs text-muted">{{ item.variant }}</p>
              <p class="text-xs text-accent mt-0.5">{{ formatPrice(item.price) }}</p>
              <div class="flex items-center gap-2 mt-1.5">
                <button type="button" :aria-label="copy.decrease.replace('{name}', item.name)" class="w-6 h-6 rounded border border-border text-muted hover:text-body transition-colors flex items-center justify-center text-sm" @click="updateQuantity(item.shopItemId, item.variantId, item.quantity - 1)">−</button>
                <span class="text-sm text-body w-4 text-center">{{ item.quantity }}</span>
                <button type="button" :aria-label="copy.increase.replace('{name}', item.name)" class="w-6 h-6 rounded border border-border text-muted hover:text-body transition-colors flex items-center justify-center text-sm" @click="updateQuantity(item.shopItemId, item.variantId, item.quantity + 1)">+</button>
                <button type="button" class="ml-auto text-xs text-subtle hover:text-danger transition-colors" @click="removeFromCart(item.shopItemId, item.variantId)">{{ copy.remove }}</button>
              </div>
            </div>
          </div>
        </div>

        <!-- Footer -->
        <div v-if="!isEmpty" class="border-t border-border px-5 py-4 space-y-3">
          <div class="flex justify-between text-sm">
            <span class="text-muted">{{ copy.total }}</span>
            <span class="font-bold text-body">{{ formattedTotal }}</span>
          </div>
          <button
            type="button"
            class="w-full rounded-card bg-accent py-3 text-sm font-bold text-on-accent hover:bg-accent-dark transition-colors"
            @click="checkout"
          >
            {{ copy.checkout }}
          </button>
          <p class="text-[10px] text-subtle text-center">{{ copy.secureNote }}</p>
        </div>
      </aside>
    </div>
  </Transition>
</template>

<style scoped>
.drawer-enter-active,
.drawer-leave-active { transition: opacity 0.2s ease; }
.drawer-enter-active aside,
.drawer-leave-active aside { transition: transform 0.25s ease; }
.drawer-enter-from,
.drawer-leave-to { opacity: 0; }
.drawer-enter-from aside,
.drawer-leave-to aside { transform: translateX(100%); }
</style>
