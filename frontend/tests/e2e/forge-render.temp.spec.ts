import { expect, test } from '@playwright/test';
import { approvedTutorWithFreeTime, verifiedStudent, loggedIn } from './backend';
import { testCatalog } from './env';

test('workspace render inspection', async ({ browser }) => {
  test.setTimeout(120000);
  const c = testCatalog();
  const startsAt = new Date(Date.now() + 86400000);
  startsAt.setHours(14, 0, 0, 0);
  const teacher = await approvedTutorWithFreeTime('tutor', 'Exam preparation and guided exercises.', 18, { startsAt, endsAt: new Date(+startsAt + 7200000) });
  const learner = await verifiedStudent('learner');
  const current = process.env.PHASE ?? 'after';
  for (const [role, person, paths] of [
    ['student', learner, ['/', '/tutors?subject_id=' + c.subjectId, '/calendar']],
    ['tutor', teacher, ['/tutor', '/tutor/availability']],
    ['coordinator', { email: c.coordinatorEmail, password: c.coordinatorPassword }, ['/coordinator', '/coordinator/verifications']],
  ] as const) {
    const api = await loggedIn(person.email, person.password);
    const context = await browser.newContext({storageState: await api.storageState(), baseURL: process.env.E2E_BASE_URL});
    await api.dispose();
    const page = await context.newPage();
    for (const width of (current === 'before' ? [1440,375] : [1440,1024,768,390,375,320])) {
      await page.setViewportSize({width, height: width < 500 ? 812 : 920});
      for (const path of paths) {
        await page.goto(path);
        await expect(page.getByRole('heading', {level:1})).toBeVisible();
        if (path.startsWith('/tutors?')) await expect(page.getByRole('link',{name: /View availability for/}).first()).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        const capture = async (label: string) => {
          expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
          await page.screenshot({path: process.env.EVIDENCE + '/' + [current,role,label,width].join('-') + '.png'});
        };
        await capture(path.split('?')[0].replaceAll('/','_').slice(1) || 'home');
        if (path.startsWith('/tutors?')) {
          await page.getByRole('link',{name: /View availability for/}).first().click();
          await expect(page.getByRole('button',{name: /^Book /}).first()).toBeVisible();
          await capture('profile');
          await page.getByRole('button',{name: /^Book /}).first().click();
          await expect(page.getByRole('button',{name: 'Send request'})).toBeVisible();
          await capture('request');
        }
      }
    }
    await context.close();
  }
});
