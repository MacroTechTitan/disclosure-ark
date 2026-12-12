import { defineConfig, devices } from '@playwright/test';

// WebAuthn needs a secure context: http://localhost qualifies, 127.0.0.1 does not match the passkey RP ID.
const baseURL = process.env.E2E_BASE_URL ?? 'http://localhost:3000';
// Software WebGL so the constellation renders in headless CI.
const launchOptions = { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] };

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 2,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL, trace: 'off', launchOptions },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, launchOptions } },
    { name: 'mobile', use: { ...devices['Pixel 7'], launchOptions }, testMatch: /homepage\.spec\.ts/ },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : { command: 'pnpm start', url: `${baseURL}/robots.txt`, reuseExistingServer: true, timeout: 120_000 },
});
