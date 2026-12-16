import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { fullCitation } from '@da/core/citation';
import { watchErrors } from './helpers';

// Review screenshots. The committed set in docs/screenshots is only overwritten when
// UPDATE_SCREENSHOTS=1 (CI sets it); local runs write to test-results/ (gitignored).
const SHOTS = process.env.UPDATE_SCREENSHOTS
  ? path.resolve(__dirname, '../../../docs/screenshots')
  : path.resolve(__dirname, '../test-results/screenshots');

test.describe('homepage (SPEC §10)', () => {
  test('hero, counters, sections and footer', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('The record, preserved.');
    await expect(
      page.getByText('A permanent, private archive of exopolitics research, testimony and historical documents. Write-once. Never deleted.'),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: 'Enter the archive' })).toHaveAttribute('href', '/register');
    await expect(page.getByRole('link', { name: 'Apply to host your research' })).toHaveAttribute('href', '/apply');

    const counters = page.getByRole('region', { name: 'Live counters' });
    for (const label of ['Records preserved', 'Researcher Archives', 'Years spanned', 'Last Bitcoin anchor']) {
      await expect(counters.getByText(label)).toBeVisible();
    }
    await expect(counters.getByText(/block 976,214/)).toBeVisible();

    for (const h of ['A reading room in front of a sealed vault.', 'Even we can’t delete it.', 'Curated across every archive.', 'One record. One citation. Forever.', 'Keep the record for the next generation.']) {
      await expect(page.getByRole('heading', { level: 2, name: h })).toBeVisible();
    }
    for (const c of ['For readers', 'For researchers', 'For history']) await expect(page.getByRole('heading', { name: c })).toBeVisible();
    for (const d of ['Upload', 'Fingerprint', 'Encrypt', 'Reading room', 'Locked vault', 'Lifeboat', 'Bitcoin anchor']) {
      await expect(page.getByRole('heading', { level: 3, name: d, exact: true })).toBeVisible();
    }
    await expect(page.getByRole('link', { name: 'Donate through ISILP' })).toHaveAttribute('href', 'https://isilp.org');
    expect(errors).toEqual([]);
  });

  test('the citation types itself out and matches SPEC §6 exactly', async ({ page }) => {
    await page.goto('/');
    const expected = fullCitation(
      {
        arkId: 'DA-JDOE-000142',
        originalFilename: 'memo_1977-03-14_radar-returns.pdf',
        title: 'Memorandum on unidentified radar returns',
        recordDate: '1977-03-14',
        recordDatePrecision: 'day',
        archiveName: 'Jane Doe Archive',
        folderDisplayPath: 'FOIA/1977/Air Force',
        researcherPublicName: 'Jane Doe',
      },
      new Date(),
    );
    const typed = page.getByTestId('cite-typed');
    await typed.scrollIntoViewIfNeeded();
    await expect(typed).toHaveText(expected, { timeout: 20_000 });
  });

  test('WebGL constellation takes over from the static starfield', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/');
    await expect(page.locator('[data-sky-ready]')).toHaveAttribute('data-sky-ready', 'webgl', { timeout: 20_000 });
    expect(errors).toEqual([]);
  });

  test('prefers-reduced-motion keeps the static starfield and loads no WebGL', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const threeRequests: string[] = [];
    page.on('request', (r) => {
      if (r.resourceType() === 'script') threeRequests.push(r.url());
    });
    await page.goto('/');
    await page.waitForTimeout(4000);
    await expect(page.locator('[data-sky-ready]')).toHaveAttribute('data-sky-ready', 'static');
    await expect(page.getByTestId('static-starfield')).toBeVisible();
    // The citation is shown in full immediately.
    await expect(page.getByTestId('cite-full')).toBeVisible();
    await expect(page.getByTestId('cite-full')).toContainText('Ark ID DA-JDOE-000142');
    const before = threeRequests.length;
    await page.mouse.wheel(0, 1200);
    await page.waitForTimeout(500);
    expect(threeRequests.length).toBe(before);
  });

  test('screenshots for review', async ({ page }, info) => {
    // A full-page capture of a live WebGL canvas, rendered on the CPU (SwiftShader) in CI, takes
    // well over the default 60 s budget at 2x device pixels. It is a review artifact, not an assertion:
    // give it 3x the budget and capture the full page at CSS scale.
    test.slow();
    fs.mkdirSync(SHOTS, { recursive: true });
    const name = info.project.name;
    await page.goto('/');
    await expect(page.locator('[data-sky-ready]')).toHaveAttribute('data-sky-ready', 'webgl', { timeout: 20_000 });
    await page.waitForTimeout(2500);
    await page.screenshot({ path: path.join(SHOTS, `home-${name}-hero.png`) });
    // Scroll in steps so the clustering and the typed citation play out, then capture the whole page.
    const height = await page.evaluate(() => document.body.scrollHeight);
    for (let y = 0; y < height; y += 600) {
      await page.evaluate((top) => window.scrollTo(0, top), y);
      await page.waitForTimeout(250);
    }
    await page.evaluate(() => window.scrollTo(0, window.innerHeight * 1.05));
    await page.waitForTimeout(3500);
    await page.screenshot({ path: path.join(SHOTS, `home-${name}-clusters.png`) });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(1500);
    await page.screenshot({ path: path.join(SHOTS, `home-${name}-full.png`), fullPage: true, scale: 'css', timeout: 120_000 });
  });
});
