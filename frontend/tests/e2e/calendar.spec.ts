import { expect, test, type Locator, type Page, type Route } from '@playwright/test';
import { approvedTutor, approvedTutorWithFreeTime, loggedIn, verifiedStudent, type Student } from './backend';
import { testCatalog } from './env';
import { logIn } from './ui';

test.use({ locale: 'en-US', timezoneId: 'Europe/Luxembourg', viewport: { width: 1280, height: 900 } });

const dates = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Luxembourg', dateStyle: 'full' });
const clock = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Luxembourg', hour: 'numeric', minute: '2-digit' });

async function signIn(page: Page, user: Pick<Student, 'email' | 'password'>) {
  await page.goto('/login');
  await logIn(page, user.email, user.password);
  await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible();
}

function fixtureDay() {
  const date = new Date(Date.now() + 2 * 86_400_000);
  date.setUTCHours(9, 0, 0, 0);
  return date;
}

async function drag(page: Page, from: Locator, deltaY: number) {
  await from.scrollIntoViewIfNeeded();
  const box = await from.boundingBox();
  if (!box) throw new Error('Could not locate gesture target');
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + deltaY, { steps: 8 });
  await page.mouse.up();
}

test('tutor selects, moves and resizes real availability from the timeline', async ({ page }) => {
  const tutor = await approvedTutor('calendar-tutor', 'Calendar fixture', 18);
  const day = fixtureDay();
  await signIn(page, tutor);
  await page.getByRole('link', { name: 'My schedule', exact: true }).click();
  await expect(page.getByRole('group', { name: 'Calendar view' }).getByRole('button', { name: 'Week', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.calendar-day-heading')).toHaveCount(7);
  const range = page.locator('.calendar-toolbar h2');
  const initial = await range.innerText();
  await page.getByRole('button', { name: 'Next date range' }).click();
  await expect(range).not.toHaveText(initial);
  await page.getByRole('button', { name: 'Today' }).click();
  await expect(range).toHaveText(initial);
  await page.locator('.calendar-filters summary').click();
  await page.locator('.calendar-mini').getByRole('button', { name: dates.format(day), exact: true }).click();
  await page.getByRole('group', { name: 'Calendar view' }).getByRole('button', { name: 'Day', exact: true }).click();
  await expect(range).toHaveText(dates.format(day));

  const ten = new Date(day);
  // Compose the slot by local hour for the browser's Luxembourg calendar.
  const dayText = dates.format(day);
  const clockLabel = `${dayText}, 10:00 AM`;
  const slot = page.getByRole('button', { name: clockLabel, exact: true });
  await expect(slot).toBeEnabled();
  await slot.focus();
  await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('Enter');
  const keyboardDraft = page.getByRole('dialog', { name: 'Create availability' });
  await expect(keyboardDraft.getByLabel('Start')).toHaveValue(/T10:00$/);
  await expect(keyboardDraft.getByLabel('End')).toHaveValue(/T11:00$/);
  await page.keyboard.press('Escape');
  await expect(keyboardDraft).toHaveCount(0);
  await drag(page, slot, 56);
  let dialog = page.getByRole('dialog', { name: 'Create availability' });
  await expect(dialog.getByLabel('Start')).toHaveValue(/T10:00$/);
  await expect(dialog.getByLabel('End')).toHaveValue(/T11:30$/);
  await dialog.getByRole('button', { name: 'Publish availability' }).click();
  await expect(page.getByText('Availability published.')).toBeVisible();

  const event = page.locator('.calendar-event').filter({ hasText: 'Availability' });
  await drag(page, event, 56);
  dialog = page.getByRole('dialog', { name: 'Edit availability' });
  await expect(dialog.getByLabel('Start')).toHaveValue(/T11:00$/);
  await expect(dialog.getByLabel('End')).toHaveValue(/T12:30$/);
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expect(event).toContainText('11:00 AM');

  await drag(page, event.locator('[data-resize]'), 28);
  await expect(dialog.getByLabel('End')).toHaveValue(/T13:00$/);
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expect(event).toHaveAccessibleName(/1:00 PM/);

  await page.getByRole('group', { name: 'Calendar view' }).getByRole('button', { name: 'Month', exact: true }).click();
  await expect(page.locator('.calendar-month thead th')).toHaveCount(7);
  await expect(page.getByRole('button', { name: /availability/i }).filter({ has: page.locator('span') }).first()).toBeVisible();
  await page.getByRole('group', { name: 'Calendar view' }).getByRole('button', { name: 'Agenda', exact: true }).click();
  await expect(page.getByRole('button', { name: /11:00 AM–1:00 PM.*Availability/i })).toBeVisible();

  ten.setUTCHours(0, 0, 0, 0);
  const api = await loggedIn(tutor.email, tutor.password);
  const windows = await api.get('/api/v1/tutors/me/availability', { params: { from: ten.toISOString(), to: new Date(+ten + 86_400_000).toISOString() } });
  const result = await windows.json() as { data: { starts_at: string; ends_at: string }[] };
  expect(result.data).toHaveLength(1);
  expect(clock.format(new Date(result.data[0].starts_at))).toBe('11:00 AM');
  expect(clock.format(new Date(result.data[0].ends_at))).toBe('1:00 PM');
  await api.dispose();
});

test('student books from tutor calendar and cancels in personal calendar on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const startsAt = fixtureDay();
  const endsAt = new Date(+startsAt + 3 * 3_600_000);
  const tutor = await approvedTutorWithFreeTime('calendar-booked-tutor', 'Calendar booking', 18, { startsAt, endsAt });
  const tutorApi = await loggedIn(tutor.email, tutor.password);
  const { id } = await (await tutorApi.get('/api/v1/auth/me')).json() as { id: string };
  await tutorApi.dispose();
  const learner = await verifiedStudent('calendar-learner');
  await signIn(page, learner);
  await page.goto(`/tutors/${id}/calendar?when=${encodeURIComponent(startsAt.toISOString())}`);
  await expect(page.getByRole('group', { name: 'Calendar view' }).getByRole('button', { name: 'Day', exact: true })).toHaveAttribute('aria-pressed', 'true');
  const available = page.getByRole('button', { name: /Available time/ });
  await expect(available).toHaveAccessibleDescription('Available');
  await available.click({ position: { x: 10, y: 30 } });
  const draft = page.getByRole('dialog', { name: 'Request a session' });
  await expect(draft.getByLabel('Start')).toHaveValue(new Date(+startsAt + 30 * 60_000).toISOString());
  await draft.getByLabel('What do you need help with?').fill('Review the calendar scheduling exercise.');
  await draft.getByRole('button', { name: 'Choose another time' }).click();
  await expect(available).toBeFocused();
  await available.click({ position: { x: 10, y: 30 } });
  await expect(draft.getByLabel('What do you need help with?')).toHaveValue('Review the calendar scheduling exercise.');
  await draft.getByRole('button', { name: 'Send request' }).click();
  await expect(page.getByText('Request sent — awaiting tutor confirmation.')).toBeVisible();
  await page.getByRole('link', { name: 'My schedule', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'My schedule', exact: true, level: 1 })).toBeVisible();
  await page.getByRole('group', { name: 'Calendar view' }).getByRole('button', { name: 'Agenda', exact: true }).click();
  const entry = page.locator('.calendar-agenda').getByRole('button', { name: /Pending request/ });
  await page.setViewportSize({ width: 1440, height: 900 });
  const overview = page.getByRole('complementary', { name: 'Schedule overview' });
  await overview.getByRole('button', { name: 'Close session details' }).click();
  await entry.click();
  await expect(overview.getByRole('heading', { name: 'Session details' })).toBeFocused();
  await overview.getByRole('button', { name: 'Manage session' }).click();
  await expect(page.getByRole('dialog', { name: testCatalog().subjectName })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(overview.getByRole('button', { name: 'Manage session' })).toBeFocused();
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(entry).toBeVisible();
  await entry.click();
  const details = page.getByRole('dialog', { name: testCatalog().subjectName });
  await details.getByRole('button', { name: /^Cancel session/ }).click();
  await details.getByLabel('Reason for cancelling').fill('The review is no longer needed.');
  await details.getByRole('button', { name: 'Cancel the session' }).click();
  await expect(page.getByRole('button', { name: /Cancelled/ })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);

  const learnerApi = await loggedIn(learner.email, learner.password);
  const sessions = async (from: string, to: string) => learnerApi.get('/api/v1/sessions/me', { params: { from, to } });
  const activeRange = await sessions(new Date(+startsAt - 1000).toISOString(), endsAt.toISOString());
  expect((await activeRange.json()).data).toHaveLength(1);
  const beyond = await sessions(endsAt.toISOString(), new Date(+endsAt + 3600000).toISOString());
  expect((await beyond.json()).data).toEqual([]);
  expect((await sessions(endsAt.toISOString(), startsAt.toISOString())).status()).toBe(422);
  expect((await learnerApi.get(`/api/v1/coordinator/tutors/${id}/schedule`, {
    params: { from: startsAt.toISOString(), to: endsAt.toISOString() },
  })).status()).toBe(403);
  await learnerApi.dispose();

  const { coordinatorEmail, coordinatorPassword } = testCatalog();
  await page.context().clearCookies();
  await signIn(page, { email: coordinatorEmail, password: coordinatorPassword });
  await page.goto(`/coordinator/tutors/${id}/calendar`);
  await page.getByRole('group', { name: 'Calendar view' }).getByRole('button', { name: 'Agenda', exact: true }).click();
  await expect(page.getByRole('button', { name: /Cancelled/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Create availability' })).toHaveCount(0);
});

test('calendar uses the actual local day length at daylight saving and retries failed loading', async ({ page }) => {
  const learner = await verifiedStudent('calendar-dst');
  await signIn(page, learner);
  const calendarReads = (url: URL) => url.pathname === '/api/v1/sessions/me' && url.searchParams.has('from');
  const failRead = (route: Route) => route.abort();
  await page.route(calendarReads, failRead);
  await page.getByRole('link', { name: 'My schedule', exact: true }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await page.unroute(calendarReads, failRead);
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);

  const tutor = await approvedTutor('calendar-dst-tutor', 'DST fixture', 18);
  const api = await loggedIn(tutor.email, tutor.password);
  const { id } = await (await api.get('/api/v1/auth/me')).json() as { id: string };
  await api.dispose();
  for (const [instant, slotCount] of [['2027-03-28T09:00:00Z', 46], ['2027-10-31T09:00:00Z', 50]] as const) {
    await page.goto(`/tutors/${id}/calendar?when=${encodeURIComponent(instant)}`);
    await page.getByRole('group', { name: 'Calendar view' }).getByRole('button', { name: 'Day', exact: true }).click();
    await expect(page.locator('.calendar-slot')).toHaveCount(slotCount);
  }
});
