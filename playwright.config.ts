import { defineConfig } from '@playwright/test';

// Uses the system Chrome so no browser download is needed; set GLOSS_BUNDLED=1 to use Playwright's own Chromium.
export default defineConfig({
  testDir: 'tests',
  timeout: 30000,
  workers: 1,
  reporter: [['list']],
  use: { channel: process.env.GLOSS_BUNDLED ? undefined : 'chrome', viewport: { width: 1280, height: 900 } },
});
