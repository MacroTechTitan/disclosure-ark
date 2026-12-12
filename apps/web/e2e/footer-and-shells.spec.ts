import { expect, test } from '@playwright/test';
import { FOOTER_CREDIT, watchErrors } from './helpers';

const ROUTES = [
  '/', '/policies', '/guide', '/register', '/login', '/apply', '/support', '/archives', '/collections',
  ...Array.from({ length: 12 }, (_, i) => `/policies/${i + 1}`),
  ...Array.from({ length: 10 }, (_, i) => `/guide/${i + 1}`),
];

test.describe('SPEC §0 footer and page shells', () => {
  for (const route of ROUTES) {
    test(`footer is verbatim on ${route}`, async ({ page }) => {
      const errors = watchErrors(page);
      const res = await page.goto(route);
      expect(res?.status()).toBe(200);
      const credit = page.getByTestId('footer-credit');
      const text = (await credit.textContent())?.replace(/\s+/g, ' ').trim();
      expect(text).toBe(FOOTER_CREDIT);
      await expect(credit.getByRole('link', { name: 'ISILP', exact: true })).toHaveAttribute('href', 'https://isilp.org');
      await expect(credit.getByRole('link', { name: 'Macro Tech Titan' })).toHaveAttribute('href', 'https://macrotechtitan.com');
      await expect(credit.getByRole('link', { name: 'Maximus Organic Systems Intelligence (OSI)' })).toHaveAttribute(
        'href',
        'https://maximus.macrotechtitan.com',
      );
      expect(errors).toEqual([]);
    });
  }

  test('policies index lists 12 sections; guide index lists 10', async ({ page }) => {
    await page.goto('/policies');
    await expect(page.locator('main ol > li')).toHaveCount(12);
    await page.goto('/guide');
    await expect(page.locator('main ol > li')).toHaveCount(10);
    await expect(page.getByRole('main').getByRole('link', { name: /How to cite/ })).toBeVisible();
  });

  test('out-of-range sections 404', async ({ page }) => {
    expect((await page.goto('/policies/13'))?.status()).toBe(404);
    expect((await page.goto('/guide/0'))?.status()).toBe(404);
    expect((await page.goto('/guide/01'))?.status()).toBe(404);
  });

  test('security headers and nonce CSP are set', async ({ request }) => {
    const res = await request.get('/');
    const csp = res.headers()['content-security-policy'] ?? '';
    expect(csp).toMatch(/script-src 'self' 'nonce-[A-Za-z0-9+/=]+' 'strict-dynamic'/);
    const scriptSrc = csp.split(';').map((d) => d.trim()).find((d) => d.startsWith('script-src ')) ?? '';
    expect(scriptSrc).not.toContain('unsafe-inline');
    expect(csp).toContain("frame-ancestors 'none'");
    expect(res.headers()['strict-transport-security']).toContain('preload');
    expect(res.headers()['x-powered-by']).toBeUndefined();
  });
});
