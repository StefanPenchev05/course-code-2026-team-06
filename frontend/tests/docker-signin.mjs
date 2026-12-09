// Run from the repository root against the Docker demo with Chromium installed.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chromium } from '@playwright/test';

const origin = 'http://127.0.0.1:5175';
const password = execFileSync('docker', ['compose', 'exec', '-T', 'api', 'printenv', 'DEMO_IDP_PASSWORD'], { encoding: 'utf8' }).trim();
const browser = await chromium.launch();
try {
  for (const entry of ['http://localhost:5175', origin]) {
    const page = await browser.newPage();
    await page.goto(entry + '/login');
    assert.equal(page.url(), origin + '/login');
    await page.getByRole('button', { name: 'Sign in with demo Keycloak' }).click();
    await page.getByRole('textbox', { name: /username|email/i }).fill('tutti-demo-student');
    await page.getByLabel('Password', { exact: true }).fill(password);
    const callback = page.waitForResponse(r => r.url().startsWith(origin + '/api/v1/auth/oidc/callback?'));
    await page.getByRole('button', { name: /sign in/i }).click();
    assert.equal((await callback).status(), 303);
    const me = await page.request.get(origin + '/api/v1/auth/me');
    assert.equal(me.status(), 200);
    assert.equal((await me.json()).verified_student, true);
    if (entry === origin) {
      const [oldSession] = (await page.context().cookies(origin)).filter(cookie => cookie.name === 'tutti_session');
      assert.ok(oldSession);
      const logout = page.waitForResponse(r => r.url() === origin + '/api/v1/auth/logout');
      await page.getByRole('button', { name: 'Log out', exact: true }).click();
      assert.equal((await logout).status(), 204);
      assert.equal((await page.context().cookies(origin)).some(c => c.name === oldSession.name), false);
      const revoked = await page.request.get(origin + '/api/v1/auth/me', {
        headers: { Cookie: oldSession.name + '=' + oldSession.value },
      });
      assert.equal(revoked.status(), 401);

      const issuer = 'http://127.0.0.1:8182/realms/tutti-demo';
      await page.waitForURL(url => url.origin + url.pathname === issuer + '/protocol/openid-connect/logout');
      await page.getByRole('button', { name: 'Logout', exact: true }).click();
      await page.waitForURL(origin + '/login');
      await page.getByRole('button', { name: 'Sign in with demo Keycloak' }).waitFor();
      const silent = await page.request.get(issuer + '/protocol/openid-connect/auth', {
        maxRedirects: 0,
        params: {
          client_id: 'tutti-backend', response_type: 'code', scope: 'openid', prompt: 'none',
          redirect_uri: origin + '/api/v1/auth/oidc/callback',
          code_challenge_method: 'S256', code_challenge: 'a'.repeat(43),
        },
      });
      assert.equal(silent.status(), 302);
      assert.equal(new URL(silent.headers().location).searchParams.get('error'), 'login_required');
      await page.getByRole('button', { name: 'Sign in with demo Keycloak' }).click();
      await page.getByRole('textbox', { name: /username|email/i }).fill('tutti-demo-student');
      await page.getByLabel('Password', { exact: true }).fill('incorrect-demo-password');
      await page.getByRole('button', { name: /sign in/i }).click();
      await page.getByText(/invalid (username or )?password/i).waitFor();
      assert.equal((await page.request.get(origin + '/api/v1/auth/me')).status(), 401);
      assert.equal((await page.context().cookies(origin)).some(c => c.name === 'tutti_session'), false);
      await page.goto(origin + '/login');
      await page.getByRole('button', { name: 'Sign in with demo Keycloak' }).click();
      await page.getByRole('textbox', { name: /username|email/i }).fill('tutti-demo-student');
      await page.getByLabel('Password', { exact: true }).fill(password);
      await page.getByRole('button', { name: /sign in/i }).click();
      await page.waitForURL(url => url.origin === origin);
      assert.equal((await page.request.get(origin + '/api/v1/auth/me')).status(), 200);
    }
    await page.close();
    console.log('PASS student sign-in from ' + entry);
  }
} catch {
  // Browser error details can include callback codes and credentials.
  throw new Error('Docker demo sign-in failed');
} finally {
  await browser.close();
}
