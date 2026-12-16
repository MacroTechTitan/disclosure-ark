import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { addVirtualAuthenticator, magicLinkFor, serviceFetch, totp, uniqueEmail, watchErrors } from './helpers';

/**
 * Task C golden path (KYC off, the launch state):
 *  1. A reader registers with an email link and sees the empty reading room. No console, no uploads.
 *  2. The first keyholder is made with the one-time bootstrap CLI, then signs in with a passkey
 *     plus an authenticator code and opens /console.
 *  3. A researcher deposit request and a keyholder request are submitted from the public forms.
 *  4. Both are approved in /console; the researcher gets an archive, the guardian becomes a keyholder.
 *  5. A reader invite is created. 6. Every action is in the audit log and the chain verifies.
 */
test.describe('Task C golden path', () => {
  test('reader, bootstrap, applications, console approvals, invite, audit', async ({ browser }) => {
    test.slow();
    const run = Date.now().toString(36).toUpperCase();
    const password = 'correct horse battery staple';

    // 1. Reader: email-link registration -> empty reading room.
    const reader = await newPage(browser, 'reader');
    const readerErrors = watchErrors(reader);
    const readerEmail = uniqueEmail('reader');
    const t0 = Date.now();
    await reader.goto('/register');
    await reader.getByLabel('Display name').fill('Test Reader');
    await reader.getByLabel('Email').fill(readerEmail);
    await reader.getByRole('button', { name: 'Email me a sign-in link' }).click();
    await expect(reader.getByTestId('register-notice')).toContainText(readerEmail);
    await reader.goto(await magicLinkFor(readerEmail, t0));
    await expect(reader).toHaveURL(/\/account\/security\?onboarding=1/);
    await expect(reader.getByTestId('account-role')).toHaveText('Member');
    await reader.getByRole('link', { name: 'Enter the reading room' }).click();
    await expect(reader).toHaveURL(/\/explore$/);
    await expect(reader.getByTestId('reading-room-empty')).toContainText('No records have been preserved yet.');
    await reader.goto('/console');
    await expect(reader).toHaveURL(/\/console\/locked$/);
    await expect(reader.getByTestId('console-locked')).toContainText('Keyholder role');
    expect(readerErrors).toEqual([]);

    // 2. First keyholder: register, passkey, authenticator app, bootstrap CLI, strong sign-in.
    const kh = await newPage(browser, 'keyholder');
    await addVirtualAuthenticator(kh);
    const khEmail = uniqueEmail('keyholder');
    await registerWithPassword(kh, 'First Keyholder', khEmail, password);
    await kh.getByRole('button', { name: 'Add a passkey' }).click();
    await expect(kh.getByRole('status')).toHaveText(/Passkey added/);
    await kh.getByRole('button', { name: 'Set up an authenticator app' }).click();
    const secret = (await kh.getByTestId('totp-secret').textContent())!.trim();
    await kh.getByLabel('6-digit code').fill(totp(secret));
    await kh.getByRole('button', { name: 'Confirm' }).click();
    await expect(kh.getByTestId('totp-status')).toHaveText('Authenticator app enrolled.');
    await bootstrap(khEmail);

    await kh.getByRole('button', { name: 'Sign out' }).click();
    await kh.goto('/login?next=/console');
    await kh.getByRole('button', { name: 'Sign in with a passkey' }).click();
    // Next 30 s window, so the enrolment code is not replayed.
    await kh.getByLabel('Authenticator code').fill(totp(secret, Date.now() + 30_000));
    await kh.getByRole('button', { name: 'Verify' }).click();
    await expect(kh).toHaveURL(/\/console$/);
    await expect(kh.getByTestId('console-nav')).toBeVisible();
    await expect(kh.getByTestId('chain-audit-log')).toContainText('chain verified');
    await kh.screenshot({ path: test.info().outputPath('console-dashboard.png'), fullPage: true });

    // 3. Public application forms.
    const researcher = await newPage(browser, 'researcher');
    const depositName = `Dana Depositor ${run}`;
    await registerWithPassword(researcher, 'Dana', uniqueEmail('depositor'), password);
    await researcher.goto('/apply');
    await researcher.getByLabel('Your public name').fill(depositName);
    await researcher.getByLabel('Your field (optional)').fill('Journalist');
    await researcher.getByLabel('Subject of the material (optional)').fill('Sighting reports');
    await researcher.getByLabel('Years covered (optional)').fill('1972-1988');
    await researcher.getByLabel('Describe the material').fill('Field notes, cassette interviews and photographs, in 14 boxes.');
    await researcher.getByLabel('Estimated size in GB (optional)').fill('40');
    await researcher.getByLabel('File types (optional)').fill('pdf, jpg, mp3');
    await researcher.getByLabel('Rights statement').fill('I hold the copyright to all of it.');
    await researcher.getByRole('button', { name: 'Send request' }).click();
    await expect(researcher.getByTestId('apply-submitted')).toBeVisible();
    await expect(researcher.getByTestId('application-status')).toHaveText('Received, waiting for review');

    const guardian = await newPage(browser, 'guardian');
    const guardianName = `Gale Guardian ${run}`;
    await registerWithPassword(guardian, 'Gale', uniqueEmail('guardian'), password);
    await guardian.goto('/apply/keyholder');
    await guardian.getByLabel('Your full name').fill(guardianName);
    await guardian.getByLabel('Your history with the field').fill('Twenty years of FOIA work.');
    await guardian.getByLabel('Why you want to help guard the record').fill('So the record survives any one of us.');
    await guardian.getByRole('button', { name: 'Send request' }).click();
    await expect(guardian.getByTestId('apply-submitted')).toBeVisible();

    // 4. Console: approve both.
    const code = `E${run}`.slice(0, 12);
    await kh.goto('/console/applications?status=submitted');
    await kh.getByRole('link', { name: `Open ${depositName}` }).click();
    await kh.getByLabel('Archive code').fill(code);
    await kh.getByLabel('Reason (recorded in the audit log)').fill('Strong collection, rights confirmed');
    await kh.getByRole('button', { name: 'Approve and create archive' }).click();
    await expect(kh.getByTestId('console-ok')).toContainText('Approved');
    await expect(kh.getByTestId('application-status')).toHaveText('Approved');

    await kh.goto('/console/applications?status=submitted');
    await kh.getByRole('link', { name: `Open ${guardianName}` }).click();
    await expect(kh.getByTestId('approval-count')).toContainText('0 of 2');
    await kh.getByLabel('Reason (recorded in the audit log)').fill('Approved by ISILP after interview');
    await kh.getByRole('button', { name: 'Approve', exact: true }).click();
    await expect(kh.getByTestId('console-ok')).toContainText('Approved');

    // 5. Invite a reader.
    const inviteEmail = uniqueEmail('invitee');
    await kh.goto('/console/invites');
    await kh.getByLabel('Email').fill(inviteEmail);
    await kh.getByLabel('Invite as').selectOption('member');
    await kh.getByLabel('Reason (recorded in the audit log)').fill('Asked to read at the conference');
    await kh.getByRole('button', { name: 'Create invitation' }).click();
    await expect(kh.getByTestId('invite-link')).toContainText('/invite/');
    const inviteLink = (await kh.getByTestId('invite-link').textContent())!.trim();
    await expect(kh.getByTestId('invites-table')).toContainText(inviteEmail);

    // The invitee opens the link while signed out: it names the invited address.
    const invitee = await newPage(browser, 'invitee');
    await invitee.goto(new URL(inviteLink).pathname);
    await expect(invitee.getByRole('heading', { level: 1 })).toContainText('You are invited');
    await expect(invitee.getByText(inviteEmail).first()).toBeVisible();

    // Members: the new roles are visible.
    await kh.goto(`/console/members?q=${encodeURIComponent('depositor')}`);
    await expect(kh.getByTestId('members-table')).toContainText('researcher');

    // 6. Access log export (audited), audit log, chain.
    await kh.goto('/console/logs');
    await expect(kh.getByTestId('chain-access-log')).toContainText('chain verified');
    const [download] = await Promise.all([kh.waitForEvent('download'), kh.getByRole('link', { name: 'Export CSV' }).click()]);
    const csv = fs.readFileSync((await download.path())!, 'utf8');
    expect(csv.split('\r\n')[0]).toBe('id,at,user_id,email,action,record_id,ark_id,ip,user_agent,meta,row_hash');

    await kh.goto('/console/audit');
    const audit = kh.getByTestId('audit-table');
    for (const action of ['application.approved', 'archive.create', 'application.approval_recorded', 'invite.create', 'console.access_log.export', 'role.change']) {
      await expect(audit).toContainText(action);
    }
    await expect(audit).toContainText('Strong collection, rights confirmed');
    await kh.screenshot({ path: test.info().outputPath('console-audit.png'), fullPage: true });
    await expect(kh.getByTestId('chain-audit-log')).toContainText('chain verified');

    // 7. The applicants see the outcome.
    await researcher.goto('/apply');
    await expect(researcher.getByTestId('application-status')).toHaveText('Approved');
    await researcher.goto('/account/security');
    await expect(researcher.getByTestId('account-role')).toHaveText('Researcher');
    await guardian.goto('/account/security');
    await expect(guardian.getByTestId('account-role')).toHaveText('Keyholder');

    // Close every context so the videos are written.
    for (const p of [reader, kh, researcher, guardian, invitee]) await p.context().close();
  });
});

/** Each person gets their own browser context, recorded to test-results/<test>/video/<who>/ (CI uploads it). */
async function newPage(browser: Browser, who: string): Promise<Page> {
  const context = await browser.newContext({
    recordVideo: { dir: test.info().outputPath('video', who), size: { width: 1280, height: 800 } },
    viewport: { width: 1280, height: 800 },
  });
  return context.newPage();
}

async function registerWithPassword(page: Page, name: string, email: string, password: string) {
  await page.goto('/register');
  await page.getByLabel('Display name').fill(name);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/account\/security\?onboarding=1/);
}

/**
 * Runs the real one-time CLI. On a database where it already ran (a CI retry, or a local re-run
 * without `pnpm db:reset`), makes the same change with the service role instead.
 */
async function bootstrap(email: string) {
  const script = path.resolve(__dirname, '../../../tools/bootstrap/first-keyholder.mjs');
  try {
    const out = execFileSync(process.execPath, [script, email], { env: process.env, encoding: 'utf8', stdio: 'pipe' });
    expect(out).toContain('is now site admin and keyholder');
    return;
  } catch (e) {
    const msg = String((e as { stderr?: string }).stderr ?? e);
    if (!/already run/.test(msg)) throw e;
  }
  const users = (await serviceFetch('/auth/v1/admin/users?per_page=1000')) as { users: { id: string; email: string }[] };
  const user = users.users.find((u) => u.email === email);
  if (!user) throw new Error(`no auth user for ${email}`);
  await serviceFetch(`/rest/v1/profiles?user_id=eq.${user.id}`, { method: 'PATCH', body: JSON.stringify({ role: 'keyholder', site_admin: true }) });
}
