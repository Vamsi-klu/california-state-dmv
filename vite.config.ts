import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { localApi } from './server/local'

export default defineConfig({
  plugins: [react(), localApi()],
  build: { target: 'es2022' },
  test: { include: ['tests/**/*.test.ts'], environment: 'node', testTimeout: 30_000 },
})
