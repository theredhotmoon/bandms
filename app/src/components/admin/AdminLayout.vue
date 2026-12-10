<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter, useRoute } from 'vue-router'
import { adminUrl } from '@/config/admin'
import { refreshUserOnce, useAuth } from '@/composables/useAuth'
import { useContentLangSync } from '@/composables/useContentLocales'
import RebuildBar from './RebuildBar.vue'
import UiLangSwitcher from './UiLangSwitcher.vue'
import AdminThemeSwitch from './AdminThemeSwitch.vue'
import NavIcon from './NavIcon.vue'
import { NAV_GROUPS, groupForPath, isGroupOpen, parseFoldedGroups, switchedOffItems, visibleNav, type NavGroupId } from '@/utils/adminNav'
import { useModuleSwitches } from '@/composables/useModuleSwitches'
import { useChangelogSeen } from '@/composables/useChangelogSeen'

const { logout, user } = useAuth()
onMounted(() => { void refreshUserOnce() })

// Every list resolves the band's content in their first language — see useLang().
useContentLangSync()

// `fill` is for full-screen editors (setlists, tech rider) that scroll their
// own panes. The main column becomes exactly one viewport tall and the slot
// takes whatever the top bar and rebuild bar leave, so the view sizes itself
// to 100% of that rather than to 100vh, which cannot know either bar is there.
defineProps<{ fill?: boolean }>()

// Below the `lg` breakpoint the sidebar is an off-canvas drawer. It closes on
// every navigation and on Escape, and the scrim is a real button so it is
// reachable without a pointer. While it is open, <main> is inert, so Tab
// cycles through the drawer and the top bar rather than the page behind the
// scrim.
const menuOpen = ref(false)
const menuButton = ref<HTMLButtonElement | null>(null)
const sidebar = ref<HTMLElement | null>(null)
function closeMenu() {
  // The closed drawer is visibility:hidden, which drops focus to <body> if it
  // was inside. Hand it back to the control that opened the drawer instead.
  if (menuOpen.value && sidebar.value?.contains(document.activeElement)) menuButton.value?.focus()
  menuOpen.value = false
}
function onKeydown(e: KeyboardEvent) { if (e.key === 'Escape') closeMenu() } // i18n-ignore: KeyboardEvent.key value
onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
const { t } = useI18n()
const router = useRouter()
const route = useRoute()

// Explicit branches rather than a computed `shell.roles.${role}` key: $t is
// typed against the English catalogue, and a template-literal key widens to
// `string`, which throws that check away. An unknown role falls through to the
// raw value rather than rendering a missing key.
const roleLabel = computed(() => {
  switch (user.value?.role) {
    case 'admin':     return t('shell.roles.admin')
    case 'member':    return t('shell.roles.member')
    case 'publisher': return t('shell.roles.publisher')
    default:          return user.value?.role ?? ''
  }
})

async function handleLogout() {
  await logout()
  router.push(adminUrl())
}

// The menu is data (utils/adminNav.ts); this only filters it for the viewer
// and the website's module switches, and remembers which groups they folded.
const viewer = computed(() => ({
  role: user.value?.role,
  // The newsletter API is superadmin-only. Hide the link only on an explicit
  // `false`: until refreshUserOnce() answers, a session stored before the flag
  // existed carries no key, and the page itself explains a 403.
  isSuperadmin: user.value?.is_superadmin,
}))
const modules = useModuleSwitches()
const groups = computed(() => visibleNav(NAV_GROUPS, viewer.value, modules.value))
// Screens left out because their website section is off: listed under the
// menu, so a missing link reads as a setting rather than a bug.
const switchedOff = computed(() => switchedOffItems(NAV_GROUPS, viewer.value, modules.value))

const { unseen: changelogUnseen } = useChangelogSeen()

const activeGroup = computed(() => groupForPath(NAV_GROUPS, route.path, adminUrl))

// Nothing is hidden behind a fold until the user folds it. Only their own
// clicks are saved, per account (a shared laptop must not hand one person's
// folds to the next). The group of the page being shown is open regardless —
// see isGroupOpen() — without that ever being written back.
const foldedKey = computed(() => `bandms.admin.navFolded.${user.value?.id ?? 'anon'}`) // i18n-ignore: localStorage key
function readStoredFolded(key: string): unknown {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') } catch { return null }
}
const folded = ref<Set<NavGroupId>>(new Set())
// Re-read when the account changes: the user can load after the shell mounts.
watch(foldedKey, key => { folded.value = parseFoldedGroups(readStoredFolded(key)) }, { immediate: true })
// The active group the user has folded on this very page, which overrides
// the "active group is open" rule until they leave it.
const foldedHere = ref(false)

function isOpen(group: NavGroupId): boolean {
  return isGroupOpen(group, folded.value, activeGroup.value, foldedHere.value)
}
function toggleGroup(group: NavGroupId) {
  const closing = isOpen(group)
  const next = new Set(folded.value)
  if (closing) next.add(group)
  else next.delete(group)
  if (group === activeGroup.value) foldedHere.value = closing
  folded.value = next
  try { localStorage.setItem(foldedKey.value, JSON.stringify([...next])) } catch { /* private mode: not remembered */ }
}

watch(() => route.path, () => {
  closeMenu()
  foldedHere.value = false
})
</script>

<template>
  <div class="admin-shell" :class="{ 'admin-shell--menu-open': menuOpen, 'admin-shell--fill': fill }">
    <header class="topbar">
      <button ref="menuButton" type="button" class="topbar-menu" :aria-expanded="menuOpen" :aria-label="menuOpen ? $t('shell.menu.close') : $t('shell.menu.open')" @click="menuOpen = !menuOpen">
        <svg v-if="!menuOpen" class="topbar-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="20" y2="17"/></svg>
        <svg v-else class="topbar-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="6" y1="6" x2="18" y2="18"/><line x1="18" y1="6" x2="6" y2="18"/></svg>
      </button>
      <RouterLink :to="adminUrl()" class="logo-mark topbar-logo">
        <span class="logo-band">Band</span><span class="logo-ms">MS</span> <!-- i18n-ignore: product wordmark -->
      </RouterLink>
    </header>

    <button v-if="menuOpen" type="button" class="scrim" :aria-label="$t('shell.menu.close')" @click="closeMenu" />

    <aside ref="sidebar" class="sidebar">
      <div class="sidebar-logo">
        <div class="logo-mark">
          <span class="logo-band">Band</span><span class="logo-ms">MS</span> <!-- i18n-ignore: product wordmark -->
        </div>
        <div class="logo-sub">{{ $t('shell.brand.subtitle') }}</div>
      </div>

      <nav class="sidebar-nav">
        <RouterLink :to="adminUrl()" class="nav-item" exact-active-class="nav-item--active">
          <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>
          {{ $t('shell.nav.dashboard') }}
        </RouterLink>

        <template v-for="group in groups" :key="group.id">
          <button
            type="button"
            class="accordion-header"
            :class="{ 'accordion-header--active': activeGroup === group.id }"
            :aria-expanded="isOpen(group.id)"
            :data-group="group.id"
            @click="toggleGroup(group.id)"
          >
            <span class="accordion-title">
              <span v-if="activeGroup === group.id && !isOpen(group.id)" class="active-dot" />
              {{ $t(group.labelKey) }}
            </span>
            <svg class="chevron" :class="{ 'chevron--open': isOpen(group.id) }" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
          </button>
          <div v-if="isOpen(group.id)" class="accordion-body">
            <RouterLink
              v-for="item in group.items"
              :key="item.path"
              :to="adminUrl(item.path)"
              class="nav-item"
              active-class="nav-item--active"
              :data-testid="item.testId"
            >
              <NavIcon :name="item.icon" />
              {{ $t(item.labelKey) }}
            </RouterLink>
          </div>
        </template>

        <div v-if="switchedOff.length" class="switched-off" data-testid="nav-switched-off">
          <p class="switched-off-heading">{{ $t('shell.switchedOff.heading') }}</p>
          <p class="switched-off-body">
            {{ $t('shell.switchedOff.body') }}
            <span class="switched-off-names">{{ switchedOff.map(i => $t(i.labelKey)).join(', ') }}</span>
          </p>
          <RouterLink :to="adminUrl('website-modules')" class="switched-off-link">{{ $t('shell.switchedOff.manage') }}</RouterLink>
        </div>
      </nav>

      <div class="sidebar-footer">
        <RouterLink :to="adminUrl('changelog')" class="nav-item" active-class="nav-item--active" data-testid="nav-changelog">
          <NavIcon name="spark" />
          {{ $t('shell.changelog.nav') }}
          <span v-if="changelogUnseen" class="unseen-dot" role="img" :aria-label="$t('shell.changelog.unseen')" :title="$t('shell.changelog.unseen')" data-testid="changelog-unseen" />
        </RouterLink>
        <UiLangSwitcher />
        <AdminThemeSwitch />
        <div v-if="user" class="sidebar-user">
          <div class="user-avatar">{{ (user.first_name?.[0] ?? '') }}{{ (user.last_name?.[0] ?? '') }}</div>
          <div class="user-info">
            <div class="user-name">{{ user.first_name }} {{ user.last_name }}</div>
            <div class="user-role">{{ roleLabel }}</div>
          </div>
        </div>
        <button @click="handleLogout" class="btn-signout">
          <svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9"/></svg>
          {{ $t('shell.signOut') }}
        </button>
      </div>
    </aside>

    <main class="main-content" :inert="menuOpen || undefined">
      <RebuildBar />
      <div class="main-content-body">
        <slot />
      </div>
    </main>
  </div>
</template>

<style scoped>
.admin-shell {
  /* Height of the fixed top bar, 0 where it is hidden; the main column is
     padded by the same value. */
  --admin-topbar-h: 0px;
  display: flex;
  min-height: 100vh;
  background: var(--c-0a0a0a);
  color: var(--c-e2e8f0);
}

/* ── Top bar (phones and tablets only) ───────────── */
.topbar {
  display: none;
  position: fixed;
  inset: 0 0 auto 0;
  z-index: 40;
  height: var(--admin-topbar-h);
  align-items: center;
  gap: 0.5rem;
  padding: 0 0.75rem;
  background: var(--c-111111);
  border-bottom: 1px solid var(--c-222222);
}
.topbar-menu {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2.5rem;
  height: 2.5rem;
  border-radius: 0.5rem;
  border: none;
  background: transparent;
  color: var(--c-e2e8f0);
  cursor: pointer;
}
.topbar-menu:hover { background: var(--c-1a1a1a); }
.topbar-icon { width: 1.25rem; height: 1.25rem; }
.topbar-logo { text-decoration: none; }

.scrim {
  display: none;
  position: fixed;
  inset: 0;
  z-index: 45;
  border: none;
  padding: 0;
  background: var(--scrim);
  cursor: pointer;
}

/* ── Sidebar ─────────────────────────────────────── */
.sidebar {
  width: 15.5rem;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  position: sticky;
  top: 0;
  height: 100vh;
  background: var(--c-111111);
  border-right: 1px solid var(--c-222222);
}

.sidebar-logo {
  padding: 1.125rem 1.25rem 1rem;
  border-bottom: 1px solid var(--c-222222);
}
.logo-mark {
  font-size: var(--fs-lg);
  font-weight: 800;
  letter-spacing: -0.03em;
  line-height: 1;
}
.logo-band { color: var(--c-e2e8f0); }
.logo-ms   { color: var(--c-ffffff); }
.logo-sub {
  font-size: var(--fs-2xs);
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: var(--track-caps);
  color: var(--c-888888);
  margin-top: 0.375rem;
}

/* ── Nav ─────────────────────────────────────────── */
.sidebar-nav {
  flex: 1;
  padding: 0.75rem 0.625rem;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
}

/* ── Accordion ───────────────────────────────────── */
.accordion-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  padding: 0.5rem 0.75rem;
  margin-top: 0.5rem;
  border-radius: 0.375rem;
  font-size: var(--fs-2xs);
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: var(--track-caps);
  color: var(--c-888888);
  background: transparent;
  border: none;
  cursor: pointer;
  transition: background 120ms, color 120ms;
  text-align: left;
}
.accordion-header:hover {
  background: var(--c-161616);
  color: var(--c-c0c0c0);
}
.accordion-header--active {
  color: var(--c-c0c0c0);
}

.accordion-title {
  display: flex;
  align-items: center;
  gap: 0.375rem;
}

.active-dot {
  width: 0.375rem;
  height: 0.375rem;
  border-radius: 9999px;
  background: var(--c-ffffff);
  flex-shrink: 0;
}

.chevron {
  width: 0.875rem;
  height: 0.875rem;
  flex-shrink: 0;
  transition: transform 180ms ease;
}
.chevron--open {
  transform: rotate(180deg);
}

.accordion-body {
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
}

/* ── Nav items ───────────────────────────────────── */
.nav-icon { width: 1rem; height: 1rem; flex-shrink: 0; opacity: 0.8; }

.nav-item {
  display: flex;
  align-items: center;
  gap: 0.625rem;
  padding: 0.5rem 0.75rem;
  border-radius: 0.375rem;
  font-size: var(--fs-sm);
  font-weight: 500;
  line-height: var(--lh-ui);
  color: var(--c-aaaaaa);
  text-decoration: none;
  cursor: pointer;
  border: none;
  width: 100%;
  background: transparent;
  transition: background 120ms, color 120ms, box-shadow 120ms;
  box-shadow: inset 2px 0 0 transparent;
  text-align: left;
}
.nav-item:hover {
  background: var(--c-1a1a1a);
  color: var(--c-e2e8f0);
}
.nav-item--active {
  background: var(--c-1f1f1f) !important;
  color: var(--c-ffffff) !important;
  font-weight: 600;
  box-shadow: inset 2px 0 0 var(--c-ffffff) !important;
}
.nav-item--active .nav-icon,
.nav-item:hover .nav-icon { opacity: 1; }

/* ── Switched-off note ───────────────────────────── */
.switched-off {
  margin: 1rem 0.25rem 0.25rem;
  padding: 0.625rem 0.75rem;
  border: 1px dashed var(--c-2a2a2a);
  border-radius: 0.375rem;
  font-size: var(--fs-2xs);
  line-height: 1.45;
  color: var(--c-888888);
}
.switched-off-heading {
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: var(--track-caps);
  margin-bottom: 0.25rem;
}
.switched-off-names { color: var(--c-c0c0c0); font-weight: 600; }
.switched-off-link {
  display: inline-block;
  margin-top: 0.375rem;
  color: var(--c-e2e8f0);
  text-decoration: underline;
  text-underline-offset: 2px;
}

.unseen-dot {
  margin-left: auto;
  width: 0.5rem;
  height: 0.5rem;
  border-radius: 9999px;
  background: var(--c-ffffff);
  flex-shrink: 0;
}

/* ── Footer ──────────────────────────────────────── */
.sidebar-footer {
  padding: 0.625rem 0.625rem;
  border-top: 1px solid var(--c-222222);
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
}

.sidebar-user {
  display: flex;
  align-items: center;
  gap: 0.625rem;
  padding: 0.5rem 0.75rem;
}
.user-avatar {
  width: 1.75rem;
  height: 1.75rem;
  border-radius: 9999px;
  background: var(--c-2a2a2a);
  color: var(--c-e2e8f0);
  font-size: var(--fs-2xs);
  font-weight: 700;
  letter-spacing: 0.02em;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  text-transform: uppercase;
}
.user-info { min-width: 0; flex: 1; }
.user-name {
  font-size: var(--fs-sm);
  font-weight: 600;
  color: var(--c-e2e8f0);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.user-role {
  font-size: var(--fs-2xs);
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--c-888888);
}

.btn-signout {
  display: flex;
  align-items: center;
  gap: 0.625rem;
  width: 100%;
  padding: 0.5rem 0.75rem;
  border-radius: 0.375rem;
  font-size: var(--fs-sm);
  font-weight: 500;
  color: var(--c-aaaaaa);
  background: transparent;
  border: none;
  cursor: pointer;
  transition: background 120ms, color 120ms;
  text-align: left;
}
.btn-signout:hover { background: var(--c-1a0a0a); color: var(--c-f87171); }

/* ── Main ────────────────────────────────────────── */
.main-content {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.main-content-body {
  flex: 1;
  width: 100%;
  /* Tables and forms stop stretching at ultrawide widths; the gutter the
     view adds (p-8) keeps the content off the sidebar's edge. */
  max-width: 96rem;
}

.admin-shell--fill .main-content {
  /* dvh, not vh: on mobile 100vh is the viewport with the browser toolbar
     retracted, so the editor's footer would sit underneath it. */
  height: 100vh;
  height: 100dvh;
  overflow: hidden;
}
.admin-shell--fill .main-content-body { min-height: 0; }
/* A printed rider runs past one page; the viewport clamp would cut it off. */
@media print {
  .admin-shell--fill .main-content { height: auto; overflow: visible; }
}

/* ── Drawer layout below lg ──────────────────────── */
@media (max-width: 1023px) {
  .admin-shell { --admin-topbar-h: 3.25rem; }
  .topbar { display: flex; }
  .scrim { display: block; }
  .sidebar {
    position: fixed;
    /* Starts under the top bar, and is sized by top/bottom rather than the
       base rule's 100vh, which on mobile runs under the browser toolbar and
       hides the footer (theme, language, sign out). */
    inset: var(--admin-topbar-h) auto 0 0;
    height: auto;
    z-index: 50;
    width: min(18rem, 86vw);
    transform: translateX(-100%);
    /* Off-screen is not hidden: without visibility the closed drawer's links
       stay in the tab order. The delay lets the slide-out finish first. */
    visibility: hidden;
    transition: transform 220ms cubic-bezier(0.2, 0, 0, 1), visibility 0s linear 220ms;
    box-shadow: var(--shadow-drawer);
  }
  /* While the drawer is open the menu button is its close control, so the
     bar rises above the drawer (50) and scrim (45). Only then: at rest it
     must stay under modals, which also sit at 50. */
  .admin-shell--menu-open .topbar { z-index: 55; }
  .admin-shell--menu-open .sidebar {
    transform: none;
    visibility: visible;
    transition: transform 220ms cubic-bezier(0.2, 0, 0, 1);
  }
  .main-content { padding-top: var(--admin-topbar-h); }
}
@media (prefers-reduced-motion: reduce) {
  /* The open-state selector is more specific, so it has to be named too. */
  .sidebar, .admin-shell--menu-open .sidebar, .chevron { transition: none; }
}
</style>
