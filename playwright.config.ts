import { defineConfig, devices } from '@playwright/test'

/* Set PW_CHROME to use a browser that is already on the machine. */
const executablePath = process.env.PW_CHROME || undefined
const port = Number(process.env.E2E_PORT ?? 5392)

export default defineConfig({
  testDir: 'e2e',
  timeout: 90_000,
  /* Hashing a password is slow on purpose, and slower still on a busy machine. */
  expect: { timeout: 15_000 },
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  reporter: 'line',
  use: { baseURL: process.env.E2E_URL ?? `http://localhost:${port}`, launchOptions: { executablePath }, trace: process.env.E2E_TRACE ? 'on' : 'off', timezoneId: 'America/Los_Angeles' },
  projects: [
    { name: 'phone', use: { ...devices['Pixel 7'] } },
    { name: 'desktop', use: { viewport: { width: 1280, height: 800 } } },
  ],
  webServer: process.env.E2E_URL ? undefined : { command: `npm run build && npx vite preview --port ${port} --strictPort --host localhost`, url: `http://localhost:${port}`, timeout: 60_000 },
})
