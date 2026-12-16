import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';

// Local Supabase keys for tests that call the database directly (apps/web/.env.local, gitignored).
const envFile = path.join(__dirname, '.env.local');
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

// WebAuthn needs a secure context: http://localhost qualifies, 127.0.0.1 does not match the passkey RP ID.
const baseURL = process.env.E2E_BASE_URL ?? 'http://localhost:3000';
// Software WebGL so the constellation renders in headless CI.
const launchOptions = { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] };
const desktop = { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, launchOptions };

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
    { name: 'desktop', use: desktop, testIgnore: /member-onboarding\.spec\.ts/ },
    { name: 'mobile', use: { ...devices['Pixel 7'], launchOptions }, testMatch: /homepage\.spec\.ts/ },
    // KYC is one global switch (ark_settings.kyc_required). Its tests turn it on, so they run
    // alone, after everything else, and turn it off again.
    { name: 'kyc', use: desktop, testMatch: /member-onboarding\.spec\.ts/, dependencies: ['desktop', 'mobile'] },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : { command: 'pnpm start', url: `${baseURL}/robots.txt`, reuseExistingServer: true, timeout: 120_000 },
});
