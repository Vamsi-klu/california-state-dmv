import { defineConfig, devices } from '@playwright/test'

/* Set PW_CHROME to use a browser that is already on the machine. */
const executablePath = process.env.PW_CHROME || undefined
const port = Number(process.env.E2E_PORT ?? 5392)

export default defineConfig({
  testDir: 'e2e',
  timeout: 90_000,
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  reporter: 'line',
  use: { baseURL: process.env.E2E_URL ?? `http://127.0.0.1:${port}`, launchOptions: { executablePath }, trace: process.env.E2E_TRACE ? 'on' : 'off', timezoneId: 'America/Los_Angeles' },
  projects: [
    { name: 'phone', use: { ...devices['Pixel 7'] } },
    { name: 'desktop', use: { viewport: { width: 1280, height: 800 } } },
  ],
  webServer: process.env.E2E_URL ? undefined : { command: `npm run build && npx vite preview --port ${port} --strictPort --host 127.0.0.1`, url: `http://127.0.0.1:${port}`, timeout: 60_000 },
})
