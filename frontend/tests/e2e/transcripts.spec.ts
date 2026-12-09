import { test, expect } from '@playwright/test';
import { loggedIn, verifiedStudent } from './backend';
import { testCatalog } from './env';
import { openAs } from './live';
import { fixture, transcript } from './transcripts';

test('a scanned transcript stays pending until an eligible human decision', async ({ browser, page }) => {
  const cat = testCatalog();
  const learner = await verifiedStudent('c3-scan');
  await openAs(page, learner, '/tutor-applications');
  await page.getByRole('button', { name: new RegExp(cat.subjectName) }).click();
  await page.getByLabel('Your grade in this subject (out of 20)').fill('18');
  await page.getByLabel('Why do you want to tutor this subject?').fill('Small group practice.');
  const chooser = page.getByLabel('Academic transcript');
  await chooser.setInputFiles({
    name: 'disguised.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('ordinary text'),
  });
  const submit = page.getByRole('button', { name: 'Submit application' });
  const response = () =>
    page.waitForResponse((r) => r.request().method() === 'POST' && r.url().endsWith('/tutor-applications'));
  let creation = response();
  await submit.click();
  expect((await creation).status()).toBe(422);
  await chooser.setInputFiles({ name: 'scan.pdf', mimeType: 'application/pdf', buffer: fixture('scanned-transcript') });
  creation = response();
  await submit.click();
  const { application_id: id, transcript: evidence } = await (await creation).json();
  expect(evidence.extraction_result).toBe('UNREADABLE');
  await expect(page.getByText('Transcript could not be read')).toBeVisible();
  const staffPage = await browser.newPage();
  const path = '/coordinator/tutor-applications/' + id;
  await openAs(staffPage, { email: cat.coordinatorEmail, password: cat.coordinatorPassword }, path);
  const download = staffPage.waitForEvent('download');
  await staffPage.getByRole('link', { name: 'Download original PDF' }).click();
  expect((await download).suggestedFilename()).toBe('transcript.pdf');
  await staffPage.getByRole('button', { name: 'Approve', exact: true }).click();
  await staffPage.getByRole('button', { name: 'Yes, approve' }).click();
  await expect(staffPage.getByText('Enter a verification note of 1–2000 bytes.')).toBeVisible();
  await staffPage
    .getByLabel(/Verification note/)
    .fill('Checked the selected subject against an independently authorized record.');
  await staffPage.getByLabel('Independently verified grade').fill('12');
  const below = staffPage.waitForResponse((r) => r.url().endsWith('/approve'));
  await staffPage.getByRole('button', { name: 'Yes, approve' }).click();
  expect((await below).status()).toBe(422);
  await staffPage.getByLabel('Independently verified grade').fill('17.75');
  await staffPage.getByRole('button', { name: 'Yes, approve' }).click();
  await expect(staffPage.getByText('Original transcript no longer retained.')).toBeVisible();
  const detail = await (await staffPage.request.get('/api/v1' + path)).json();
  expect(detail.data).toMatchObject({
    status: 'APPROVED',
    grade: '18.00',
    verified_grade: '17.75',
    transcript: { file_available: false, extracted_grade: null },
  });
  await staffPage.close();
});

test('one application survives concurrent matching uploads and oversized documents return 422', async () => {
  const cat = testCatalog();
  const student = await verifiedStudent('c3-concurrent');
  const api = await loggedIn(student.email, student.password);
  try {
    const body = {
      subject_id: cat.subjectId,
      grade: '17.50',
      description: 'Synthetic evidence test',
      transcript: transcript(17.5),
    };
    const tooBig = { ...body.transcript, buffer: Buffer.alloc(5 * 1024 * 1024 + 1) };
    expect(
      (await api.post('/api/v1/tutor-applications', { multipart: { ...body, transcript: tooBig } })).status(),
    ).toBe(422);
    const results = await Promise.all([1, 2].map(() => api.post('/api/v1/tutor-applications', { multipart: body })));
    expect(results.map((r) => r.status()).sort()).toEqual([201, 409]);
    expect((await results.find((r) => r.status() === 201)!.json()).transcript).toMatchObject({
      extraction_result: 'MATCH',
      extracted_grade: '17.50',
    });
  } finally {
    await api.dispose();
  }
});
