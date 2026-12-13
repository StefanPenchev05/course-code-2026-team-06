// Exercise local fixture accounts through the isolated demo's real SSO and API.
import { chromium } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const origin = 'http://127.0.0.1:5174';
const directory = join(process.env.LOCALAPPDATA || join(homedir(), '.local/share'), 'TuttiDemo', 'rebuild');
const { password } = JSON.parse(await readFile(join(directory, 'environment.json'), 'utf8'));
const browser = await chromium.launch();
const fixture = (kind, n) =>
  createHash('md5')
    .update('rebuild:' + kind + ':' + n)
    .digest('hex')
    .replace(/^(........)(....)(....)(....)(............)$/, '$1-$2-$3-$4-$5');
async function login(role, suspended = false) {
  const ctx = await browser.newContext({ baseURL: origin });
  const page = await ctx.newPage();
  await page.goto('/api/v1/auth/oidc/login');
  await page.getByLabel(/username|email/i).waitFor();
  assert.equal(new URL(page.url()).origin, 'http://127.0.0.1:8181');
  await page.getByLabel(/username|email/i).fill('tutti-demo-' + role);
  await page.getByLabel('Password', { exact: true }).fill(password);
  const callback = page.waitForResponse(response => new URL(response.url()).pathname === '/api/v1/auth/oidc/callback');
  await page.getByRole('button', { name: /sign in/i }).click();
  const response = await callback;
  if (suspended) {
    assert.equal(response.status(), 403);
    assert.equal((await ctx.request.get('/api/v1/auth/me')).status(), 401);
    await ctx.close();
    console.log('Verified suspended identity was denied a session');
    return;
  }
  await page.getByRole('heading', { name: role === 'coordinator' ? 'Faculty overview' : /Welcome,/ }).waitFor();
  console.log('Verified SSO for ' + role);
  return ctx.request;
}
async function request(api, path, data) {
  const response = await api.fetch('/api/v1' + path, {
    method: data === undefined ? 'GET' : 'POST',
    data,
    headers: { Origin: origin },
  });
  if (!response.ok()) throw Error('HTTP ' + response.status() + ' for ' + path.split('?')[0]);
  return response.status() === 204 ? undefined : response.json();
}
try {
  const staff = await login('coordinator');
  const userPath = '/coordinator/users/' + fixture('person', 38);
  const student = await login('student');
  const tutor = await login('tutor');
  for (const role of ['arts', 'science', 'discipline', 'applicant']) await login(role);
  const history = await request(staff, userPath + '/audit-history?category=SUSPENSION');
  if (!history.data.length) {
    await request(staff, userPath + '/suspend', { reason: 'Synthetic account suspended following a faculty review.' });
  }
  if (!history.data.length || history.data[0].is_suspended) {
    await login('suspended', true);
  }
  const queue = await request(student, '/sessions/me?limit=100');
  const tutorId = 'f6000000-0000-4000-8000-000000000012';
  // Sessions start on the policy's grid (D22). A free time clipped to `from`
  // can begin at any minute, so each booking uses the first grid start in it.
  const step = (await request(student, '/public/policy')).data.booking.start_step_minutes * 60000;
  const gridStart = (w) => Math.ceil(Date.parse(w.starts_at) / step) * step;
  for (const [i, action] of ['pending', 'accept', 'decline'].entries()) {
    const description = [
      'Review the next problem set',
      'Prepare for the course assessment',
      'Discuss practice exercises',
    ][i];
    if (queue.data.some((s) => s.description === description)) continue;
    const from = new Date(Date.now() + 26 * 3600000);
    const to = new Date(Date.now() + 7 * 86400000);
    const windows = (
      await request(
        student,
        '/tutors/' + tutorId + '/availability?from=' + from.toISOString() + '&to=' + to.toISOString(),
      )
    ).data;
    const slot = windows.find((w) => Date.parse(w.ends_at) - gridStart(w) >= 3600000);
    assert.ok(slot);
    const { data: s } = await request(student, '/sessions', {
      offering_id: 'f6000000-0000-4000-8000-000000000022',
      availability_slot_id: slot.id,
      starts_at: new Date(gridStart(slot)).toISOString(),
      duration_minutes: 60,
      mode: 'ONLINE',
      purpose: 'HOMEWORK',
      description,
    });
    if (action !== 'pending')
      await request(
        tutor,
        '/tutors/me/session-requests/' + s.id + '/' + action,
        action === 'accept'
          ? { meeting_link: 'https://meeting.example.test/study' }
          : { reason: 'I cannot meet at this time.' },
      );
  }
  const base = '/coordinator/sponsor-reports';
  const options = (await request(staff, base + '/options')).data;
  const saved = (await request(staff, base)).data;
  for (const termName of ['Pilot semester', 'Previous semester']) {
    const term = options.semesters.find((t) => t.name === termName);
    let snapshot;
    for (const sponsor of options.sponsors) {
      const report =
        saved.find((r) => r.sponsor_name === sponsor.name && r.semester_name === termName) ??
        (await request(staff, base, { sponsor_id: sponsor.id, semester_id: term.id })).data;
      assert.equal(report.figures_hidden, termName === 'Pilot semester');
      const measures = [report.active_users, report.sessions_held, report.average_rating];
      if (snapshot) assert.deepEqual(measures, snapshot);
      snapshot = measures;
      const csv = await staff.get('/api/v1' + base + '/' + report.id + '/export');
      assert.equal(csv.status(), 200);
      assert.doesNotMatch(
        await csv.text(),
        /@example\.test|[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-|DEMO-S|student_number|user_id/i,
      );
    }
  }
  console.log('Verified additional identities, booking states, sponsor suppression, frozen totals and aggregate CSV.');
} catch (error) {
  process.exitCode = 1;
  console.error(error.message.startsWith('HTTP ') ? error.message : 'Scenario check failed (' + error.name + ').');
} finally {
  await browser.close();
}
