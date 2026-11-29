// Run once against a fresh local demo. This creates fictional application data.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chromium, expect } from '@playwright/test';

const origin = 'http://localhost:5173';
const password = process.env.DEMO_IDP_PASSWORD;
const database = process.env.DATABASE_URL;
if (!password || !/^postgres:\/\/tutti:[a-f0-9]{48}@127\.0\.0\.1:55432\/tutti_demo\?sslmode=disable$/.test(database ?? '')) {
  throw new Error('Load the generated .env.demo for the disposable demo.');
}
const sql = (query, variables = []) => execFileSync('psql', ['-XqAt', '-v', 'ON_ERROR_STOP=1', ...variables, database], {
  input: query, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'],
}).trim();
const id = (suffix) => `f6000000-0000-4000-8000-000000000${suffix}`;
const browser = await chromium.launch();
let stage = 'starting';
async function session(role, title) {
  stage = `Keycloak login for ${role}`;
  const context = await browser.newContext({ baseURL: origin, extraHTTPHeaders: { Origin: origin } });
  const page = await context.newPage();
  await page.goto('/login');
  await page.getByRole('button', { name: /sign in with demo keycloak/i }).click();
  await page.getByRole('textbox', { name: /username|email/i }).fill(`tutti-demo-${role}`);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: /sign in/i }).click();
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
  return context.request;
}
async function request(api, path, expected, data) {
  const response = await api.fetch(`/api/v1${path}`, { method: data === undefined ? 'GET' : 'POST', data });
  assert.equal(response.status(), expected, path);
  return expected === 204 ? null : response.json();
}
try {
  const student = await session('student', /Welcome, Demo Student/);
  const tutor = await session('tutor', /Welcome, Demo Tutor/);
  const coordinator = await session('coordinator', /Welcome, Demo Coordinator/);
  const pending = await session('pending', /Welcome, Demo Pending Student/);
  await request(pending, '/tutors', 403);

  stage = 'booking and tutor application transitions';
  const start = new Date();
  const end = new Date(+start + 8 * 86_400_000);
  const { data: windows } = await request(student, `/tutors/${id('012')}/availability?from=${start.toISOString()}&to=${end.toISOString()}`, 200);
  const select = (index) => ({ window: windows[index].id, start: windows[index].starts_at });
  async function book(index, description) {
    const slot = select(index);
    const { data } = await request(student, '/sessions', 201, {
      offering_id: id('022'), availability_slot_id: slot.window, starts_at: slot.start,
      duration_minutes: 60, mode: 'ONLINE', purpose: 'EXAM_PREPARATION', description,
    });
    assert.match(data.id, /^[0-9a-f-]{36}$/);
    return data.id;
  }
  const accepted = await book(0, 'Demonstration acceptance');
  await request(tutor, `/tutors/me/session-requests/${accepted}/accept`, 200, { meeting_link: 'https://meeting.example.test/demo' });
  await request(student, `/sessions/${accepted}/cancel`, 200, { reason: 'Demonstration cancellation' });
  const declined = await book(1, 'Demonstration decline');
  await request(tutor, `/tutors/me/session-requests/${declined}/decline`, 200, { reason: 'Demonstration refusal' });
  const reference = await book(5, 'Reference booking for expiry');
  // Simulate a previously submitted request whose correct expiry is already due.
  sql(`
    WITH source AS (SELECT * FROM tutoring_sessions WHERE id=:'reference'::uuid),
    request_times AS (SELECT now()-interval '49 hours' AS sent, starts_at+interval '1 hour' AS start, * FROM source),
    seeded AS (
      INSERT INTO tutoring_sessions(student_id,tutor_id,offering_id,availability_slot_id,policy_id,
        semester_id,faculty_id,starts_at,ends_at,duration_minutes,mode,purpose,description,requested_at,expires_at)
      SELECT student_id,tutor_id,offering_id,availability_slot_id,policy_id,semester_id,faculty_id,
        start,start+interval '1 hour',60,mode,purpose,'Demo expiry scenario',sent,sent+interval '48 hours'
      FROM request_times RETURNING *
    )
    INSERT INTO session_status_history(session_id,to_status,changed_at,actor_kind,changed_by_user_id)
    SELECT id,'REQUESTED',requested_at,'USER',student_id FROM seeded;
  `, ['-v', `reference=${reference}`]);
  const apply = (description) => request(student, '/tutor-applications', 201,
    { subject_id: id('003'), grade: 18, description });
  const rejected = await apply('Demonstration application rejection');
  await request(coordinator, `/coordinator/tutor-applications/${rejected.application_id}/reject`, 204, { reason: 'Demonstration rejection' });
  const approved = await apply('Demonstration application approval');
  await request(coordinator, `/coordinator/tutor-applications/${approved.application_id}/approve`, 204, {});

  stage = 'outbox and Mailpit delivery';
  const types = ['NEW_REQUEST', 'REQUEST_ACCEPTED', 'REQUEST_DECLINED', 'REQUEST_EXPIRED',
    'SESSION_CANCELLED', 'APPLICATION_APPROVED', 'APPLICATION_REJECTED'];
  await expect.poll(() => Number(sql(`SELECT count(DISTINCT type) FROM notifications WHERE email_status='SENT'
    AND type::text IN (${types.map((type) => `'${type}'`).join(',')});`)), { timeout: 45_000 }).toBe(types.length);
  const subjects = sql(`SELECT DISTINCT subject FROM notifications WHERE email_status='SENT'
    AND type::text IN (${types.map((type) => `'${type}'`).join(',')});`).split('\n');
  const inbox = await (await fetch('http://127.0.0.1:8025/api/v1/messages')).json();
  for (const subject of subjects) assert.ok(inbox.messages.some((message) => message.Subject === subject), subject);
  console.log(`Passed four browser sign-ins and verified ${types.join(', ')} in both the sent outbox and Mailpit.`);
} catch (error) {
  // Browser errors can contain login inputs or the callback URL.
  const hint = error?.name === 'AssertionError' ? ` (${error.actual} expected ${error.expected})` : '';
  console.error(`Demo smoke failed during ${stage}${hint}.`);
  process.exitCode = 1;
} finally {
  await browser.close();
}
