import { createRouter, createWebHistory } from 'vue-router'
import { adminUrl } from '@/config/admin'
import type { UserRole } from '@/types/auth'
import { routeTitle } from '@/utils/documentTitle'
import { claimReload, isStaleChunkError } from '@/utils/staleChunk'

declare module 'vue-router' {
  interface RouteMeta {
    requiresAuth?: boolean
    requiredRole?: UserRole | UserRole[]
  }
}

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    // The SPA has no public home page — Caddy sends "/" to Astro, so this route
    // is unreachable through the real site. It exists for dev, where the admin
    // container can be browsed directly on :8082, and resolves through
    // adminUrl() so it follows the panel wherever it is configured to live.
    {
      path: '/',
      redirect: adminUrl(),
    },

    // ── Fan account portal ────────────────────────────────────────────
    {
      path: '/account',
      name: 'fan-account',
      component: () => import('@/views/FanAccountView.vue'),
    },
    {
      path: '/tickets/claim/:token',
      name: 'ticket-claim',
      component: () => import('@/views/TicketClaimView.vue'),
    },

    // ── Admin panel ────────────────────────────────────────────────────
    //
    // The panel root carries NO requiresAuth, and that is the whole point: it
    // renders the sign-in form when signed out and the dashboard when signed
    // in, so there is no separate /login URL for a scanner to find. Everything
    // below it is guarded normally and bounces here, which shows the form.
    {
      path: adminUrl(),
      name: 'admin',
      component: () => import('@/views/admin/AdminEntry.vue'),
    },
    {
      path: adminUrl('band-profile'),
      name: 'admin-band-profile',
      component: () => import('@/views/admin/BandProfileAdminView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: adminUrl('band-members'),
      name: 'admin-band-members',
      component: () => import('@/views/admin/BandMembersAdminView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: adminUrl('bands'),
      name: 'admin-bands',
      component: () => import('@/views/admin/BandsAdminView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: adminUrl('venues'),
      name: 'admin-venues',
      component: () => import('@/views/admin/VenuesAdminView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: adminUrl('concerts'),
      name: 'admin-concerts',
      component: () => import('@/views/admin/ConcertsAdminView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: adminUrl('posts'),
      name: 'admin-posts',
      component: () => import('@/views/admin/PostsAdminView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: adminUrl('tags'),
      name: 'admin-tags',
      component: () => import('@/views/admin/TagsAdminView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: adminUrl('photos'),
      name: 'admin-photos',
      component: () => import('@/views/admin/PhotosAdminView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: adminUrl('releases'),
      name: 'admin-releases',
      component: () => import('@/views/admin/ReleasesAdminView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: adminUrl('tours'),
      name: 'admin-tours',
      component: () => import('@/views/admin/ToursAdminView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: adminUrl('press-releases'),
      name: 'admin-press-releases',
      component: () => import('@/views/admin/PressReleasesAdminView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: adminUrl('shop'),
      name: 'admin-shop',
      component: () => import('@/views/admin/ShopAdminView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/tech-rider',
      name: 'tech-rider-preview',
      component: () => import('@/views/TechRiderPreviewView.vue'),
    },
    {
      path: '/tech-rider/:id',
      name: 'tech-rider-preview-id',
      component: () => import('@/views/TechRiderPreviewView.vue'),
    },
    // Music videos were folded into the video library (Nov 2026). The old
    // URL is bookmarked and linked from the career checklist's history.
    { path: adminUrl('music-videos'), redirect: adminUrl('clips') },
    {
      path: adminUrl('clips'),
      name: 'admin-clips',
      component: () => import('@/views/admin/ClipsAdminView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: adminUrl('instruments'),
      name: 'admin-instruments',
      component: () => import('@/views/admin/InstrumentsAdminView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: adminUrl('pitch'),
      name: 'admin-pitch',
      component: () => import('@/views/admin/PitchGeneratorView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: adminUrl('promotion'),
      name: 'admin-promotion',
      component: () => import('@/views/admin/PromotionView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: adminUrl('authors'),
      name: 'admin-authors',
      component: () => import('@/views/admin/AuthorsAdminView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: adminUrl('band-calendar'),
      name: 'admin-band-calendar',
      component: () => import('@/views/admin/BandCalendarView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: adminUrl('tech-rider'),
      name: 'admin-tech-rider',
      component: () => import('@/views/admin/TechRiderAdminView.vue'),
      meta: { requiresAuth: true, requiredRole: 'admin' },
    },
    {
      path: adminUrl('newsletter'),
      name: 'admin-newsletter',
      component: () => import('@/views/admin/NewsletterAdminView.vue'),
      meta: { requiresAuth: true, requiredRole: 'admin' },
    },
    {
      path: adminUrl('users'),
      name: 'admin-users',
      component: () => import('@/views/admin/UsersAdminView.vue'),
      meta: { requiresAuth: true, requiredRole: 'admin' },
    },
    {
      path: adminUrl('assistant'),
      name: 'admin-assistant',
      component: () => import('@/views/admin/AssistantInboxView.vue'),
      meta: { requiresAuth: true, requiredRole: 'admin' },
    },
    {
      path: adminUrl('assistant/settings'),
      name: 'admin-assistant-settings',
      component: () => import('@/views/admin/AssistantSettingsView.vue'),
      meta: { requiresAuth: true, requiredRole: 'admin' },
    },
    {
      path: adminUrl('activity'),
      name: 'admin-activity',
      component: () => import('@/views/admin/ActivityLogView.vue'),
      meta: { requiresAuth: true, requiredRole: 'admin' },
    },
    {
      path: adminUrl('setlists'),
      name: 'admin-setlists',
      component: () => import('@/views/admin/SetlistsAdminView.vue'),
      meta: { requiresAuth: true, requiredRole: 'admin' },
    },
    {
      path: adminUrl('my-profile'),
      name: 'admin-my-profile',
      component: () => import('@/views/admin/MyProfileView.vue'),
      meta: { requiresAuth: true, requiredRole: 'member' },
    },
    {
      path: adminUrl('my-setups'),
      name: 'admin-my-setups',
      component: () => import('@/views/admin/MySetupsView.vue'),
      meta: { requiresAuth: true, requiredRole: 'member' },
    },
    {
      path: adminUrl('concerts/:concertId/tickets'),
      name: 'admin-concert-tickets',
      component: () => import('@/views/admin/ConcertTicketListView.vue'),
      meta: { requiresAuth: true },
    },
    {
      // Admin-only: the list carries fan emails (the API enforces it too).
      path: adminUrl('comments'),
      name: 'admin-comments',
      component: () => import('@/views/admin/CommentsAdminView.vue'),
      meta: { requiresAuth: true, requiredRole: 'admin' },
    },
    {
      path: adminUrl('fan-accounts'),
      name: 'admin-fan-accounts',
      component: () => import('@/views/admin/FanAccountsAdminView.vue'),
      meta: { requiresAuth: true, requiredRole: 'admin' },
    },
    {
      path: adminUrl('door'),
      name: 'admin-door',
      component: () => import('@/views/admin/DoorCheckView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: adminUrl('website-modules'),
      name: 'admin-website-modules',
      component: () => import('@/views/admin/WebsiteModulesView.vue'),
      meta: { requiresAuth: true, requiredRole: 'admin' },
    },
    {
      path: adminUrl('faqs'),
      name: 'admin-faqs',
      component: () => import('@/views/admin/FaqsAdminView.vue'),
      meta: { requiresAuth: true, requiredRole: 'admin' },
    },
    {
      path: adminUrl('hero-images'),
      name: 'admin-hero-images',
      component: () => import('@/views/admin/HeroImagesAdminView.vue'),
      meta: { requiresAuth: true, requiredRole: 'admin' },
    },
    {
      // Every signed-in role: the changelog covers what each of them uses.
      path: adminUrl('changelog'),
      name: 'admin-changelog',
      component: () => import('@/views/admin/ChangelogView.vue'),
      meta: { requiresAuth: true },
    },
    // Unknown admin URLs land on the panel root. Scoped to the admin prefix
    // on purpose: a site-wide catch-all would answer /login with the sign-in
    // form, recreating the dedicated login URL that was removed so scanners
    // can't find the panel (see the root CLAUDE.md, "The front door").
    {
      path: adminUrl(':pathMatch(.*)*'),
      redirect: adminUrl(),
    },
  ],
})

// Block path-traversal sequences in route params
const TRAVERSAL_RE = /(\.\.|\/\/|\\|%2e%2e|%252e)/i

router.beforeEach((to) => {
  for (const [key, value] of Object.entries(to.params)) {
    const raw = Array.isArray(value) ? value.join('/') : value
    if (TRAVERSAL_RE.test(raw)) {
      console.warn(`[router] Blocked suspicious param "${key}": ${raw}`) // i18n-ignore: developer console diagnostic
      // 'admin', not 'home': the SPA no longer serves a public home page, and a
      // name vue-router cannot resolve throws instead of blocking. 'admin' also
      // degrades correctly — it renders the sign-in form when signed out.
      return { name: 'admin' }
    }
  }

  // 'admin' is the panel root, which renders the sign-in form for a signed-out
  // visitor. There is no dedicated login route to send them to any more.
  const hasToken = typeof localStorage !== 'undefined' ? localStorage.getItem('auth_token') : null
  if (to.meta.requiresAuth && !hasToken) {
    return { name: 'admin' }
  }

  if (to.meta.requiredRole) {
    const stored = typeof localStorage !== 'undefined' ? localStorage.getItem('auth_user') : null
    let userRole: string | undefined
    if (stored) {
      try {
        userRole = (JSON.parse(stored) as { role?: string })?.role
      } catch {
        userRole = undefined
      }
    }
    const required = Array.isArray(to.meta.requiredRole)
      ? to.meta.requiredRole
      : [to.meta.requiredRole]
    if (!userRole || !required.includes(userRole as UserRole)) {
      return adminUrl()
    }
  }
})

// Per-page <title> updates (WCAG 2.4.2). The map and the band-name suffix
// live in utils/documentTitle.ts — this file cannot reach the catalogue at
// module scope, and the suffix was a hardcoded band name.
router.afterEach((to) => {
  document.title = routeTitle(typeof to.name === 'string' ? to.name : '')
})

// A tab opened before a deploy asks for chunks the deploy deleted. Load the
// page for real so the browser picks up the new index.html. A route chunk
// fails inside a navigation, so it reloads into the page that was clicked;
// any other lazy import (a quick-add form) reloads the page it is on.
// `href`, not `fullPath`: it carries the history base.
let navigating = false
router.beforeEach(() => {
  navigating = true
})
router.afterEach(() => {
  navigating = false
})

const reloadOnce = (): boolean => claimReload(() => window.sessionStorage, Date.now())

router.onError((err, to) => {
  navigating = false
  if (isStaleChunkError(err) && reloadOnce()) {
    window.location.assign(router.resolve(to).href)
    return
  }
  // Registering a handler stops vue-router logging; keep failures visible.
  console.error(err) // i18n-ignore: developer console diagnostic
})

// Vite fires this for any failed dynamic import in a production build.
window.addEventListener('vite:preloadError', () => {
  if (!navigating && reloadOnce()) window.location.reload()
})

export default router
