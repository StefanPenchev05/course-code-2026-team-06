import { expect, request, test } from '@playwright/test';
import { suspendUser, verifiedStudent } from './backend';
import { E2E } from './env';
import { waitUntilLive } from './live';
import { logIn } from './ui';

// Browser journeys for issue #28 (session expiry and account blocking) against
// the real Go API, PostgreSQL and Redis.

test('an expired session is explained, and logging in again returns to the same page', async ({ page, context }) => {
  const student = await verifiedStudent('expiry');
  await page.goto('/login');
  await logIn(page, student.email, student.password);
  await expect(page.getByRole('heading', { name: `Welcome, ${student.name}` })).toBeVisible();
  await page.getByRole('link', { name: 'Find a tutor' }).first().click();
  await expect(page).toHaveURL(/\/tutors$/);
  await waitUntilLive(page);

  // Revoke through an independent API context, so the browser retains its
  // original cookie and observes the loss while still on the protected page.
  const cookie = (await context.cookies()).find((item) => item.name === 'tutti_session');
  expect(cookie).toBeDefined();
  const api = await request.newContext({
    baseURL: E2E.baseURL,
    extraHTTPHeaders: { Cookie: `tutti_session=${cookie!.value}`, Origin: E2E.baseURL },
  });
  try {
    expect((await api.post('/api/v1/auth/logout')).status()).toBe(204);
  } finally {
    await api.dispose();
  }
  await expect(page.getByText('Your session ended')).toBeVisible({ timeout: 25_000 });
  await expect(page).toHaveURL(/\/login$/);

  await logIn(page, student.email, student.password);
  await expect(page).toHaveURL(/\/tutors$/);
  await expect(page.getByText('Your session ended')).toHaveCount(0);
});

test('a student suspended while logged in is told why the app stopped working', async ({ page }) => {
  const student = await verifiedStudent('suspended');
  await page.goto('/login');
  await logIn(page, student.email, student.password);
  await expect(page.getByRole('heading', { name: `Welcome, ${student.name}` })).toBeVisible();
  await page.getByRole('link', { name: 'Find a tutor' }).first().click();
  await expect(page).toHaveURL(/\/tutors$/);
  await waitUntilLive(page);

  const me = (await (await page.request.get('/api/v1/auth/me')).json()) as { id: string };
  await suspendUser(me.id, 'E2E: suspended to test the session notice.');

  await expect(page.getByText("This account can't be used right now")).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible();

  await logIn(page, student.email, student.password);
  await expect(page.getByRole('alert')).toContainText("This account can't log in right now");
});
