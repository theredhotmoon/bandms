<script setup lang="ts">
import { onMounted } from 'vue'
import AdminLayout from '@/components/admin/AdminLayout.vue'
import ChangelogEntries from '@/components/admin/changelog/ChangelogEntries.vue'
import { useChangelogSeen } from '@/composables/useChangelogSeen'
import { parseChangelog } from '@/utils/changelog'
// The repo-root changelog, as text. Imported here so it lands in this route's
// lazy chunk only; app/Dockerfile copies it into the build.
import changelogMd from '../../../../CHANGELOG.md?raw'

const releases = parseChangelog(changelogMd)
const { markSeen } = useChangelogSeen()
onMounted(markSeen)
</script>

<template>
  <AdminLayout>
    <div class="page-wrap">
      <div>
        <h1 class="page-title">{{ $t('shell.changelog.title') }}</h1>
        <div class="page-sub">{{ $t('shell.changelog.intro') }}</div>
      </div>
      <ChangelogEntries :releases="releases" />
    </div>
  </AdminLayout>
</template>

<style scoped>
.page-wrap  { padding: 1.5rem; display: flex; flex-direction: column; gap: 1.25rem; max-width: 52rem; }
.page-title { font-size: var(--fs-lg); font-weight: 700; color: var(--c-e2e8f0); }
.page-sub   { font-size: var(--fs-sm); color: var(--c-475569); margin-top: 0.2rem; }
</style>
