import { expect, test } from '@playwright/test';
import { addVirtualAuthenticator, serviceRpc, totp, uniqueEmail, watchErrors } from './helpers';

/**
 * Phase 1 acceptance (SPEC §13): a test member can register, pass KYC and see an empty reading room.
 * Runs against the local Supabase stack with KYC_MODE=stub, with identity checks switched ON
 * (the "kyc" Playwright project runs these alone, after the other projects).
 */
test.describe('member onboarding (KYC required)', () => {
  test.describe.configure({ mode: 'serial' });
  test.beforeAll(async () => {
    await serviceRpc('set_kyc_required', { p_required: true, p_reason: 'e2e: KYC tests' });
  });
  test.afterAll(async () => {
    await serviceRpc('set_kyc_required', { p_required: false, p_reason: 'e2e: KYC tests done' });
  });

  test('register → passkey → KYC (stub) → empty reading room → passkey sign-in', async ({ page }) => {
    const errors = watchErrors(page);
    await addVirtualAuthenticator(page);
    const email = uniqueEmail('member');

    await page.goto('/register');
    await page.getByLabel('Display name').fill('Test Member');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill('correct horse battery staple');
    await page.getByRole('button', { name: 'Create account' }).click();

    await expect(page).toHaveURL(/\/account\/security\?onboarding=1/);
    await expect(page.getByTestId('account-identity-check')).toHaveText(/not started/i);

    // Unverified members cannot enter the reading room.
    await page.goto('/explore');
    await expect(page).toHaveURL(/\/verify/);

    await page.goto('/account/security?onboarding=1');
    await page.getByRole('button', { name: 'Add a passkey' }).click();
    await expect(page.getByRole('status')).toHaveText(/Passkey added/);
    await expect(page.getByTestId('passkey-list').locator('li')).toHaveCount(1);

    await page.getByRole('link', { name: 'Continue to identity verification' }).click();
    await expect(page.getByTestId('kyc-status')).toContainText('not started');
    await page.getByRole('button', { name: 'Start verification' }).click();
    await expect(page).toHaveURL(/\/verify\/stub\?session=stub-/);
    await page.getByRole('button', { name: 'Approve (simulated)' }).click();

    await expect(page).toHaveURL(/\/verify$/);
    await expect(page.getByTestId('kyc-status')).toContainText('approved');
    await page.getByRole('link', { name: 'Enter the reading room' }).click();
    await expect(page).toHaveURL(/\/explore$/);
    await expect(page.getByTestId('reading-room-empty')).toContainText('The reading room is open');
    await expect(page.getByTestId('reading-room-empty')).toContainText('No records have been preserved yet.');

    // Sign out, then back in with the passkey alone.
    await page.goto('/account/security');
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/$/);
    await page.goto('/login');
    await page.getByRole('button', { name: 'Sign in with a passkey' }).click();
    await expect(page).toHaveURL(/\/explore$/);
    await page.goto('/account/security');
    await expect(page.getByTestId('account-this-session')).toHaveText('Passkey');
    expect(errors).toEqual([]);
  });

  test('declined KYC keeps the reading room closed', async ({ page }) => {
    await page.goto('/register');
    await page.getByLabel('Display name').fill('Declined Member');
    await page.getByLabel('Email').fill(uniqueEmail('declined'));
    await page.getByLabel('Password').fill('correct horse battery staple');
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page).toHaveURL(/onboarding=1/);
    await page.goto('/verify');
    await page.getByRole('button', { name: 'Start verification' }).click();
    await page.getByRole('button', { name: 'Decline (simulated)' }).click();
    await expect(page.getByTestId('kyc-status')).toContainText('declined');
    await page.goto('/explore');
    await expect(page).toHaveURL(/\/verify/);
  });

  test('TOTP enrolment and step-up at sign-in', async ({ page }) => {
    const email = uniqueEmail('totp');
    const password = 'correct horse battery staple';
    await page.goto('/register');
    await page.getByLabel('Display name').fill('TOTP Member');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill(password);
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page).toHaveURL(/onboarding=1/);

    await page.getByRole('button', { name: 'Set up an authenticator app' }).click();
    const secret = (await page.getByTestId('totp-secret').textContent())!.trim();
    await page.getByLabel('6-digit code').fill(totp(secret));
    await page.getByRole('button', { name: 'Confirm' }).click();
    await expect(page.getByTestId('totp-status')).toHaveText('Authenticator app enrolled.');

    await page.getByRole('button', { name: 'Sign out' }).click();
    await page.goto('/login?next=/account/security');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill(password);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.getByLabel('Authenticator code').fill(totp(secret));
    await page.getByRole('button', { name: 'Verify' }).click();
    await expect(page).toHaveURL(/\/account\/security$/);
    await expect(page.getByTestId('account-this-session')).toHaveText('Authenticator code');
  });

  test('the webhook rejects unsigned and mis-signed deliveries', async ({ request }) => {
    const body = JSON.stringify({ session_id: 'x', status: 'Approved', vendor_data: '00000000-0000-0000-0000-000000000000' });
    const unsigned = await request.post('/api/kyc/didit/webhook', { data: body, headers: { 'content-type': 'application/json' } });
    expect(unsigned.status()).toBe(401);
    const bad = await request.post('/api/kyc/didit/webhook', {
      data: body,
      headers: { 'content-type': 'application/json', 'x-signature': 'ab'.repeat(32), 'x-timestamp': String(Math.floor(Date.now() / 1000)) },
    });
    expect(bad.status()).toBe(401);
  });
});
