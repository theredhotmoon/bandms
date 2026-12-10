import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath, URL } from 'node:url'
import { readFileSync } from 'node:fs'
import { changelogEntryCount } from './src/utils/changelog'

// The sidebar's "What's new" dot needs only the entry count, not the whole
// 100+ KB file, which loads with the page itself. The file lives at the repo
// root, outside app/ — app/Dockerfile copies it in for the image build. A
// missing file means no dot, never a failed build.
function changelogCount(): number {
  try { return changelogEntryCount(readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8')) } catch { return 0 }
}

// Where `pnpm dev` forwards /api and /storage. Defaults to the frontend
// container's usual port; override when FRONTEND_PORT in the root .env differs
// (e.g. API_PROXY_TARGET=http://localhost:80 pnpm dev).
const apiProxyTarget = process.env.API_PROXY_TARGET ?? 'http://localhost:8081'

export default defineConfig({
  define: {
    __CHANGELOG_COUNT__: JSON.stringify(changelogCount()),
  },
  plugins: [
    // @ts-ignore — FullCalendar types cause spurious overload mismatch
    vue(),
    // @ts-ignore
    tailwindcss(),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: apiProxyTarget,
        changeOrigin: true,
      },
      '/storage': {
        target: apiProxyTarget,
        changeOrigin: true,
      },
    },
  },
})
