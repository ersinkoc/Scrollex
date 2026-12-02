import { defineConfig } from 'vitest/config'
import { playwright } from '@vitest/browser-playwright'

// Real-browser tests: layout, scrolling, ResizeObserver and animation frames that jsdom does not have.
// Run with `npm run test:browser` (CI installs Playwright's Chromium). Locally an installed Chrome can be
// used instead of downloading one: `PW_CHANNEL=chrome npm run test:browser`.
const channel = process.env.PW_CHANNEL

export default defineConfig({
  test: {
    include: ['tests/browser/**/*.browser.{ts,tsx}'],
    testTimeout: 30000,
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(channel ? { launchOptions: { channel } } : {}),
      instances: [{ browser: 'chromium' }],
    },
  },
})
