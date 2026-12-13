import fs from 'node:fs';
import path from 'node:path';
import { homedir } from 'node:os';
import assert from 'node:assert/strict';
import { chromium, expect } from '@playwright/test';

const directory = path.join(process.env.LOCALAPPDATA || path.join(homedir(), '.local/share'), 'TuttiDemo', 'rebuild');
const origin = 'http://127.0.0.1:5174';
const issuerOrigin = 'http://127.0.0.1:8181';
const inboxUrl = 'http://127.0.0.1:8026/api/v1/messages?limit=100';
const emailTitles = {
  'New tutoring request': 'tutor@example.test',
  'Tutoring request accepted': 'student@example.test',
  'Tutoring session cancelled': 'tutor@example.test',
};
const reason = 'Browser verification complete; releasing this demonstration slot.';
const description = 'Demo browser verification ' + Date.now();
const subject = 'Software Engineering';
const ok = (msg) => console.log('PASS ' + msg);
let stage = 'starting browser';
let browser,
  student,
  sessionId,
  cancelled = false,
  submitted = false;
let expectedStart, tutorId, bookingStart, bookingEnd;
const frames = new Map();
async function login(role, name, password) {
  stage = role + ' SSO';
  const context = await browser.newContext({ baseURL: origin, locale: 'en-US', timezoneId: 'Europe/Luxembourg' });
  const page = await context.newPage();
  page.setDefaultTimeout(18000);
  const events = [];
  frames.set(page, events);
  page.on('websocket', (socket) => {
    const url = new URL(socket.url());
    if (url.host !== '127.0.0.1:5174' || url.pathname !== '/ws') return;
    socket.on('framereceived', ({ payload }) => {
      try {
        const event = JSON.parse(String(payload));
        if (event.version === 1 && event.type === 'booking.changed') events.push(event.entityId);
      } catch {}
    });
  });
  await page.goto('/login');
  await page.getByRole('button', { name: /sign in with demo keycloak/i }).click();
  const username = page.getByRole('textbox', { name: /username|email/i });
  await username.waitFor();
  assert.equal(new URL(page.url()).origin, issuerOrigin);
  assert.ok(new URL(page.url()).pathname.startsWith('/realms/tutti-demo/'));
  await username.fill('tutti-demo-' + role);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: /sign in/i }).click();
  await page.getByRole('heading', { name: role === 'coordinator' ? 'Faculty reviews' : 'Welcome, ' + name, exact: true }).waitFor();
  assert.equal(new URL(page.url()).origin, origin);
  const me = await context.request.get('/api/v1/auth/me');
  assert.equal(me.status(), 200);
  const user = await me.json();
  assert.equal(user.name, name);
  assert.ok(user.roles.includes(role === 'pending' ? 'student' : role));
  if (role === 'student' || role === 'tutor') assert.equal(user.verified_student, true);
  if (role === 'pending') assert.equal(user.verification_status, 'PENDING');
  if (role === 'coordinator') assert.ok(user.coordinator_faculty_id);
  ok(role + ' Keycloak sign-in, application callback and role');
  return page;
}
async function inbox() {
  const response = await fetch(inboxUrl, { signal: AbortSignal.timeout(6000) });
  assert.equal(response.status, 200);
  return (await response.json()).messages ?? [];
}
async function main() {
  const password = JSON.parse(fs.readFileSync(path.join(directory, 'environment.json'), 'utf8')).password;
  browser = await chromium.launch();
  student = await login('student', 'Demo Student', password);
  const tutor = await login('tutor', 'Demo Tutor', password);
  const coordinator = await login('coordinator', 'Demo Coordinator', password);
  const pending = await login('pending', 'Demo Pending Student', password);
  stage = 'pending restrictions';
  await pending.getByText('Your registration is waiting for approval', { exact: true }).waitFor();
  assert.equal((await pending.request.get('/api/v1/tutors')).status(), 403);
  ok('pending account is restricted');
  stage = 'coordinator navigation';
  await coordinator.getByRole('heading', { name: 'Faculty reviews', exact: true }).waitFor();
  await coordinator.getByRole('link', { name: 'Participation' }).click();
  await coordinator.getByText('Approved tutors', { exact: true }).waitFor();
  await coordinator.getByRole('link', { name: 'Reviews' }).click();
  await coordinator.getByRole('link', { name: 'Student registrations', exact: true }).click();
  await coordinator.getByRole('heading', { name: 'Student registrations', exact: true }).waitFor();
  await coordinator.getByRole('link', { name: 'Demo Pending Student', exact: true }).waitFor();
  ok('coordinator dashboard totals and registration queue');
  stage = 'session persistence';
  await student.reload();
  await student.getByRole('heading', { name: 'Welcome, Demo Student', exact: true }).waitFor();
  assert.equal((await student.request.get('/api/v1/auth/me')).status(), 200);
  ok('student session survived reload');
  await student.setViewportSize({ width: 390, height: 844 });
  await student.getByRole('navigation', { name: 'Main' }).waitFor();
  stage = 'tutor discovery and availability';
  await student.getByRole('link', { name: 'Find a tutor', exact: true }).first().click();
  await student.getByLabel('Subject',{exact:true}).fill(subject);
  await student
    .getByRole('list', { name: 'Subjects in your program' })
    .getByRole('button', { name: /Software Engineering/ })
    .click();
  await student.getByRole('link', { name: 'Demo Tutor', exact: true }).click();
  await student.getByRole('heading', { name: 'Demo Tutor', exact: true }).waitFor();
  await student.getByRole('heading', { name: subject, exact: true }).waitFor();
  tutorId = new URL(student.url()).pathname.split('/').pop();
  const windows = student.getByRole('button', { name: /^Book / });
  await windows.first().waitFor();
  await windows.last().click();
  const form = student.getByRole('region', { name: /^Book / });
  await form.getByLabel('Purpose').selectOption('EXAM_PREPARATION');
  await form.getByLabel('Length').selectOption('60');
  const screenshots = path.join(directory, 'screens', 'redesign');
  fs.mkdirSync(screenshots, { recursive: true });
  await form.screenshot({ path: path.join(screenshots, 'booking-mobile.png') });
  const when = form.getByLabel('Start', { exact: true });
  expectedStart = Date.parse(await when.inputValue());
  assert.ok(expectedStart > Date.now() + 26 * 3600000);
  await form.getByLabel('What do you need help with?').fill(description);
  ok('subject search, tutor profile and free time more than 26 hours ahead');
  stage = 'tutor live queue connection';
  await tutor.getByRole('link', { name: 'Teaching', exact: true }).first().click();
  await tutor.getByRole('heading', { name: /Requests waiting for you/ }).waitFor();
  await tutor.locator('html[data-live="open"]').waitFor({ state: 'attached' });
  const baseline = new Set((await inbox()).map((m) => m.ID));
  stage = 'student booking form';
  const responseAfter = (page, pathname) =>
    page.waitForResponse((r) => r.request().method() === 'POST' && new URL(r.url()).pathname === pathname);
  submitted = true;
  const [booked] = await Promise.all([
    responseAfter(student, '/api/v1/sessions'),
    form.getByRole('button', { name: 'Request a session', exact: true }).click(),
  ]);
  assert.equal(booked.status(), 201);
  const booking = (await booked.json()).data;
  sessionId = booking.id;
  bookingStart = Date.parse(booking.starts_at);
  bookingEnd = Date.parse(booking.ends_at);
  assert.equal(bookingStart, expectedStart);
  assert.equal(booking.status, 'REQUESTED');
  await student.getByText('Request sent', { exact: true }).waitFor();
  ok('student requested a real session through the booking form');
  stage = 'live tutor booking notification';
  const card = tutor.getByRole('listitem').filter({ hasText: description });
  await card.getByRole('button', { name: /^Accept / }).waitFor();
  await expect.poll(() => frames.get(tutor).includes(sessionId), { timeout: 14000 }).toBe(true);
  ok('authenticated tutor /ws received the new booking and queue updated without reload');
  stage = 'tutor acceptance and student live update';
  await student.getByRole('navigation', { name: 'Main' }).waitFor();
  await student
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'My sessions', exact: true })
    .click();
  const mine = student.getByRole('listitem').filter({ hasText: description });
  await mine.getByText('Waiting for tutor', { exact: true }).waitFor();
  await student.locator('html[data-live="open"]').waitFor({ state: 'attached' });
  await card.getByRole('button', { name: /^Accept / }).click();
  await card.getByLabel('Meeting link').fill('https://meeting.example.test/browser-verification');
  const [accepted] = await Promise.all([
    responseAfter(tutor, '/api/v1/tutors/me/session-requests/' + sessionId + '/accept'),
    card.getByRole('button', { name: 'Accept the session', exact: true }).click(),
  ]);
  assert.equal(accepted.status(), 200);
  assert.equal((await accepted.json()).data.status, 'ACCEPTED');
  await mine.getByText('Confirmed', { exact: true }).waitFor();
  ok('tutor accepted through Teaching and the student saw confirmation live');
  stage = 'student cancellation';
  await mine.getByText('Session options', { exact: true }).click();
  await mine.getByRole('button', { name: /^Cancel session/ }).click();
  await mine.getByLabel('Reason for cancellation').fill(reason);
  const [cancellation] = await Promise.all([
    responseAfter(student, '/api/v1/sessions/' + sessionId + '/cancel'),
    mine.getByRole('button', { name: 'Cancel the session', exact: true }).click(),
  ]);
  assert.equal(cancellation.status(), 200);
  const result = (await cancellation.json()).data;
  assert.equal(result.status, 'CANCELLED');
  cancelled = true;
  assert.notEqual(result.is_late_cancellation, true);
  await student.getByRole('button', { name: 'All sessions', exact: true }).click();
  await mine.getByText('Cancelled', { exact: true }).waitFor();
  const range = new URLSearchParams({
    from: new Date(bookingStart - 86400000).toISOString(),
    to: new Date(bookingEnd + 86400000).toISOString(),
  });
  const available = await student.request.get('/api/v1/tutors/' + tutorId + '/availability?' + range);
  assert.equal(available.status(), 200);
  assert.ok(
    (await available.json()).data.some(
      (w) =>
        w.id === booking.availability_slot_id &&
        Date.parse(w.starts_at) <= bookingStart &&
        Date.parse(w.ends_at) >= bookingEnd,
    ),
  );
  ok('student cancelled through My sessions; original time was released');
  stage = 'worker notification delivery to Mailpit';
  await expect
    .poll(
      async () => {
        const fresh = (await inbox()).filter((m) => !baseline.has(m.ID));
        return Object.entries(emailTitles).every(([subject, email]) =>
          fresh.some((m) => m.Subject === subject && m.To?.some((to) => to.Address === email)),
        );
      },
      { timeout: 60000, intervals: [500, 1000, 2000] },
    )
    .toBe(true);
  ok('Mailpit received new request, acceptance and cancellation emails for their intended demo recipients');
}
main()
  .catch((error) => {
    console.error(
      'FAIL ' +
        stage +
        ' (' +
        (['TimeoutError', 'AssertionError'].includes(error?.name) ? error.name : 'check failed') +
        ')',
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    try {
      if (submitted && !cancelled && student) {
        if (!sessionId) {
          const lookup = await student.request.get('/api/v1/sessions/me?limit=50');
          const list = (await lookup.json()).data;
          sessionId = list.find((s) => s.description === description && Date.parse(s.starts_at) === expectedStart)?.id;
        }
        if (sessionId) {
          const current = (await (await student.request.get('/api/v1/sessions/' + sessionId)).json()).data;
          if (
            current.description === description &&
            Date.parse(current.starts_at) === expectedStart &&
            ['REQUESTED', 'ACCEPTED'].includes(current.status)
          ) {
            const release = await student.request.post('/api/v1/sessions/' + sessionId + '/cancel', {
              headers: { Origin: origin },
              data: { reason },
            });
            assert.equal(release.status(), 200);
            ok('released verification booking after an interrupted check');
          }
        }
      }
    } catch {
      console.error('FAIL verification booking cleanup');
      process.exitCode = 1;
    }
    if (browser) await browser.close();
  });
