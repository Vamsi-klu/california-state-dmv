import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'
import { localApi } from './server/local.ts'
import { MIND_VERSION } from './src/brain/mind.ts'

/** Preloads the Latin variable font so it fetches in parallel with the entry CSS. */
const preloadLatinFont = (): Plugin => ({
  name: 'preload-latin-font',
  transformIndexHtml: {
    order: 'post',
    handler(_html, ctx) {
      if (!ctx.bundle) return
      const file = Object.keys(ctx.bundle).find((name) => /overpass-latin-wght-normal.*\.woff2$/.test(name))
      if (!file) return
      return [{ tag: 'link', attrs: { rel: 'preload', as: 'font', type: 'font/woff2', href: `/${file}`, crossorigin: '' }, injectTo: 'head' }]
    },
  },
})

export default defineConfig({
  plugins: [react(), localApi(), preloadLatinFont()],
  define: { __MIND_VERSION__: JSON.stringify(MIND_VERSION) },
  build: { target: 'es2022' },
  test: { include: ['tests/**/*.test.ts'], environment: 'node', globalSetup: ['tests/api-setup.ts'], testTimeout: 30_000, hookTimeout: 60_000 },
})
