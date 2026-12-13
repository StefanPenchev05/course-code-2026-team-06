// Seed pending cases or exercise independent Keycloak review journeys in the local rebuild.
import AxeBuilder from '@axe-core/playwright';
import { chromium } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';

async function setAppearance(page, theme) {
  const appearance = page.locator('select[aria-label="Appearance"]');
  await appearance.waitFor({ state: 'attached' });
  const settings = page.getByRole('button', { name: 'Account and more' });
  const signedIn = await settings.isVisible();
  if (signedIn) await settings.click();
  await appearance.selectOption(theme);
  if (signedIn) await page.keyboard.press('Escape');
}

const origin = 'http://127.0.0.1:5174';
const issuer = 'http://127.0.0.1:8181';
const settings = join(
  process.env.LOCALAPPDATA || join(homedir(), '.local/share'),
  'TuttiDemo',
  'rebuild',
  'environment.json',
);
const { password } = JSON.parse(await readFile(settings, 'utf8'));
const browser = await chromium.launch();
async function signIn(context, role) {
  const page = await context.newPage();
  await page.goto('/api/v1/auth/oidc/login');
  await page.getByLabel(/username|email/i).waitFor();
  assert.equal(new URL(page.url()).origin, issuer);
  await page.getByLabel(/username|email/i).fill('tutti-demo-' + role);
  await page.getByLabel('Password', { exact: true }).fill(password);
  const callback = page.waitForResponse((r) => new URL(r.url()).pathname === '/api/v1/auth/oidc/callback');
  await page.getByRole('button', { name: /sign in/i }).click();
  assert.equal((await callback).status(), 303);
  return page;
}

async function verifyAccessibility() {
  for (const role of ['c3-upload', 'coordinator']) {
    const context = await browser.newContext({ baseURL: origin });
    try {
      const page = await signIn(context, role);
      if (role === 'coordinator') {
        const queue = await (
          await context.request.get('/api/v1/coordinator/tutor-applications?status=PENDING&limit=100')
        ).json();
        const item = queue.data.find((a) => a.extraction_result === 'MISMATCH');
        assert.ok(item, 'Seed the pending mismatch before scanning');
        await page.goto('/coordinator/tutor-applications/' + item.id);
        await page.getByLabel(/Verification note/).waitFor();
      } else {
        await page.goto('/tutor-applications?apply=1');
        await page.getByLabel('Subject', { exact: true }).fill('PEER-001');
        await page.getByRole('button', { name: /Linear Algebra I/ }).click();
        await page.getByLabel('Academic transcript').setInputFiles({
          name: 'matching-grade.pdf',
          mimeType: 'application/pdf',
          buffer: await readFile(
            new URL('../../backend/tests/fixtures/transcripts/matching-grade.pdf', import.meta.url),
          ),
        });
      }
      for (const width of [390, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        for (const theme of ['light', 'dark']) {
          await setAppearance(page, theme);
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
          const audit = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
          assert.deepEqual(
            audit.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
            [],
          );
          console.log('Accessibility passed', role, width, theme);
        }
      }
    } finally {
      await context.close();
    }
  }
}

async function verifyJourneys() {
  const staff = await browser.newContext({ baseURL: origin });
  const reviewer = await signIn(staff, 'coordinator');
  try {
    for (const [role, filename, declared, expected, label, verified] of [
      ['check-match', 'matching-grade', '17.50', 'MATCH', 'Grade matches', '17.50'],
      ['check-mismatch', 'mismatching-grade', '18.00', 'MISMATCH', 'Grade differs', '16.50'],
      ['check-scan', 'scanned-transcript', '17.50', 'UNREADABLE', 'Transcript could not be read', null],
    ]) {
      const applicant = await browser.newContext({ baseURL: origin });
      try {
        const page = await signIn(applicant, 'c3-' + role);
        const pdf = await readFile(
          new URL('../../backend/tests/fixtures/transcripts/' + filename + '.pdf', import.meta.url),
        );
        const rows = await (await applicant.request.get('/api/v1/tutor-applications/me')).json();
        let item = rows.data.find(
          (a) => a.transcript?.extraction_result === expected && a.subject_name === 'Linear Algebra I',
        );
        if (!item) {
          await page.goto('/tutor-applications?apply=1');
          await page.getByLabel('Subject', { exact: true }).fill('PEER-001');
          await page.getByRole('button', { name: /Linear Algebra I/ }).click();
          await page.getByLabel(/Your grade in this subject/).fill(declared);
          await page
            .getByLabel('Why do you want to tutor this subject?')
            .fill('Synthetic C3 verification of course eligibility.');
          const upload = page.getByLabel('Academic transcript');
          const submit = page.getByRole('button', { name: 'Submit application' });
          const response = () =>
            page.waitForResponse((r) => r.request().method() === 'POST' && r.url().endsWith('/tutor-applications'));
          if (role === 'check-scan') {
            await upload.setInputFiles({
              name: 'invalid.pdf',
              mimeType: 'application/pdf',
              buffer: Buffer.from('ordinary text'),
            });
            const bad = response();
            await submit.click();
            assert.equal((await bad).status(), 422);
            await upload.setInputFiles({
              name: 'large.pdf',
              mimeType: 'application/pdf',
              buffer: Buffer.alloc(5 * 1024 * 1024 + 1),
            });
            await page.getByText('Choose a PDF of at most 5 MiB.').waitFor();
            assert.equal(
              (await (await applicant.request.get('/api/v1/tutor-applications/me')).json()).data.filter(
                (a) => a.status === 'PENDING',
              ).length,
              0,
            );
          }
          await upload.setInputFiles({ name: filename + '.pdf', mimeType: 'application/pdf', buffer: pdf });
          const posted = response();
          await submit.click();
          const created = await posted;
          assert.equal(created.status(), 201);
          const data = await created.json();
          assert.equal(data.transcript.extraction_result, expected);
          await page.getByText(label, { exact: true }).waitFor();
          item = { id: data.application_id, status: 'PENDING' };
        }
        const path = '/coordinator/tutor-applications/' + item.id;
        await reviewer.goto(path);
        await reviewer.getByText(label, { exact: true }).waitFor();
        if (item.status === 'PENDING') {
          const downloaded = reviewer.waitForEvent('download');
          await reviewer.getByRole('link', { name: 'Download original PDF' }).click();
          assert.deepEqual(await readFile(await (await downloaded).path()), pdf);
          if (expected !== 'MATCH') {
            await reviewer.getByRole('button', { name: 'Approve', exact: true }).click();
            await reviewer.getByRole('button', { name: 'Yes, approve' }).click();
            await reviewer.getByText('Enter a verification note of 1–2000 bytes.').waitFor();
          }
          if (verified === null) {
            await reviewer.getByRole('button', { name: 'Reject', exact: true }).click();
            await reviewer
              .getByLabel('Reason for rejecting')
              .fill('The synthetic evidence did not establish the qualification.');
            await reviewer.getByRole('button', { name: 'Reject application' }).click();
          } else {
            if (expected === 'MATCH') await reviewer.getByRole('button', { name: 'Approve', exact: true }).click();
            else {
              await reviewer
                .getByLabel(/Verification note/)
                .fill(
                  'I read the selected course row in the synthetic PDF and confirmed the eligible score independently.',
                );
              await reviewer.getByLabel('Independently verified grade').fill(verified);
            }
            await reviewer.getByRole('button', { name: 'Yes, approve' }).click();
          }
        }
        await reviewer.getByText('Original transcript no longer retained.').waitFor();
        const detail = (await (await staff.request.get('/api/v1' + path)).json()).data;
        assert.equal(detail.status, verified ? 'APPROVED' : 'REJECTED');
        assert.equal(detail.grade, declared);
        assert.equal(detail.transcript.extraction_result, expected);
        if (verified) assert.equal(detail.verified_grade, verified);
        assert.equal((await staff.request.get('/api/v1' + path + '/transcript')).status(), 404);
        console.log('Verified Keycloak browser journey', expected, detail.status);
      } finally {
        await applicant.close();
      }
    }
  } finally {
    await staff.close();
  }
}

try {
  if (process.argv.includes('--accessibility')) await verifyAccessibility();
  else if (process.argv.includes('--verify')) await verifyJourneys();
  else
    for (const [label, filename, grade, result] of [
      ['match', 'matching-grade', '17.50', 'MATCH'],
      ['mismatch', 'mismatching-grade', '18.00', 'MISMATCH'],
      ['missing', 'subject-not-found', '17.50', 'SUBJECT_NOT_FOUND'],
      ['scan', 'scanned-transcript', '17.50', 'UNREADABLE'],
    ]) {
      const context = await browser.newContext({ baseURL: origin });
      try {
        await signIn(context, 'c3-' + label);
        const me = await (await context.request.get('/api/v1/auth/me')).json();
        const subjects = await (
          await context.request.get('/api/v1/programs/' + me.program_id + '/subjects?limit=100')
        ).json();
        const subject = subjects.data.find((s) => s.code === 'PEER-001');
        assert.ok(subject, 'Applicant needs PEER-001 in their current program');
        let rows = await (await context.request.get('/api/v1/tutor-applications/me')).json();
        let saved = rows.data.find((a) => a.subject_id === subject.id && a.transcript?.extraction_result === result);
        if (!saved) {
          const path = new URL('../../backend/tests/fixtures/transcripts/' + filename + '.pdf', import.meta.url);
          const created = await context.request.post('/api/v1/tutor-applications', {
            headers: { Origin: origin },
            multipart: {
              subject_id: subject.id,
              grade,
              description: 'I can guide students through linear algebra exercises.',
              transcript: { name: filename + '.pdf', mimeType: 'application/pdf', buffer: await readFile(path) },
            },
          });
          assert.equal(created.status(), 201);
          rows = await (await context.request.get('/api/v1/tutor-applications/me')).json();
          saved = rows.data.find((a) => a.subject_id === subject.id && a.transcript?.extraction_result === result);
        }
        assert.ok(saved, 'Expected stored extraction result');
        console.log(label, saved.status, saved.transcript.extraction_result);
      } finally {
        await context.close();
      }
    }
} finally {
  await browser.close();
}
