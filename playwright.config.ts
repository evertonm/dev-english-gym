import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests/browser',
  fullyParallel: true,
  retries: 0,
  workers: 2,
  use: {
    baseURL: 'http://127.0.0.1:5178',
    launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH },
    screenshot: 'only-on-failure',
  },
  webServer: { env: {VITE_CONVEX_URL:'https://example.convex.cloud'}, command: 'npm run dev:frontend -- --host 127.0.0.1 --port 5178 --strictPort', url: 'http://127.0.0.1:5178/tests/fixtures/learning.html', reuseExistingServer: !process.env.CI },
})
