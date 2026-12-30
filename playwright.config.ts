import { existsSync } from 'node:fs';
import { defineConfig } from '@playwright/test';

// Some sandboxes ship their own Chromium; elsewhere run `npx playwright install chromium`.
const local = '/opt/pw-browsers/chromium';

export default defineConfig({
  testDir: 'tests/e2e',
  use: {
    baseURL: 'http://localhost:4173',
    viewport: { width: 1280, height: 820 },
    launchOptions: process.env.PW_EDGE ? { channel: 'msedge' } : existsSync(local) ? { executablePath: local } : {},
  },
  webServer: { command: 'npm run build && npm run preview -- --port 4173', url: 'http://localhost:4173', reuseExistingServer: false },
});
