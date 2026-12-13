// Read-only visual checks for the isolated SSO demo. Run from the repository root.
import AxeBuilder from '@axe-core/playwright';
import { chromium, firefox, webkit } from '@playwright/test';
import { readFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { homedir } from 'node:os';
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

const base = join(process.env.LOCALAPPDATA || join(homedir(), '.local/share'), 'TuttiDemo', 'rebuild');
const engine = process.argv[2] === 'firefox' ? firefox : process.argv[2] === 'webkit' ? webkit : chromium;
const output = join(base, 'screens', process.argv[2] ?? 'redesign');
const password = JSON.parse(await readFile(join(base, 'environment.json'), 'utf8')).password;
const origin = 'http://127.0.0.1:5174';
await mkdir(output, { recursive: true });
const browser = await engine.launch();
const routes = {
  student: [
    '/',
    '/tutors',
    '/tutors?subject_id=f6000000-0000-4000-8000-000000000003',
    '/tutors/f6000000-0000-4000-8000-000000000012',
    '/sessions',
    '/tutor-applications',
    '/report',
  ],
  tutor: ['/tutor', '/tutor/availability', '/tutor/availability?view=add', '/tutor/availability?view=weekly', '/tutor/subjects', '/tutor/activity'],
  coordinator: [
    '/coordinator',
    '/coordinator/participation',
    ...['verifications', 'tutor-applications', 'tutors', 'issues', 'no-show-reports', 'flags', 'sponsor-reports'].map(
      (s) => '/coordinator/' + s,
    ),
  ],
  pending: ['/'],
};
const checkLayouts = process.argv.includes('--layout');
async function reviewLayout(page, name) {
  for (const theme of ['light','dark']) {
    await setAppearance(page, theme);
    for (const width of [360,390,768,1024,1440,1920]) {
      await page.setViewportSize({width,height:900});
      const stats = await page.evaluate(async () => {
        await document.fonts.ready;
        return {width:document.documentElement.scrollWidth, font:document.fonts.status === 'loaded',
          other:[...document.querySelectorAll('h1,h2,button,select,input,textarea,.wordmark,main p')].filter(el=>el.getClientRects().length && !getComputedStyle(el).fontFamily.includes('system-ui')).map(el=>el.tagName)};
      });
      assert.ok(stats.width<=width, name+' overflows at '+width);
      assert.ok(stats.font && !stats.other.length, name+' uses an unexpected font: '+stats.other.join(','));
      if(name==='booking') await page.locator('.booking').scrollIntoViewIfNeeded();
      if(name==='faculty-schedule' || name.startsWith('tutor-') && (name.endsWith('week') || name.endsWith('day'))) await page.locator('.schedule-board').first().scrollIntoViewIfNeeded();
      if (width===390 || width===1440) await page.screenshot({path:join(output,name+'-'+theme+'-'+width+'.png'),animations:'disabled'});
    }
  }
  await page.setViewportSize({width:1440,height:960});
}
async function auditPage(page) {
  try {
    const report = await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
    for (const violation of report.violations) console.error(violation.id, violation.nodes.map(n => [n.target, n.failureSummary]));
    return report;
  } catch (error) {
    // Axe runs only on authenticated Tutti pages, after the provider flow.
    console.error('Accessibility scan failed on',new URL(page.url()).pathname,String(error.message).split('\n').slice(0,3).join(' '));
    throw error;
  }
}

// Read-only checks against the shared subjects in the large demo data (infra/demo-large.sql).
// The demo student's program contains every subject, so every program's subjects are shared with it (D03).
async function verifyAcademicBrowse(page) {
  const faculty = page.getByLabel('Faculty', {exact:true});
  const program = page.getByLabel('Study program');
  await page.goto('/tutors?mode=browse');
  await faculty.selectOption({label:'Faculty of Humanities, Education and Social Sciences'});
  await page.getByLabel('Study level').selectOption('BACHELOR');
  await program.selectOption({label:'Bachelor in Psychology'});
  const subjects = page.getByRole('list',{name:'Subjects in the selected program'});
  await subjects.getByRole('button',{name:/Software Engineering/}).click();
  const results = page.locator('.tutor-results h3 a');
  await results.first().waitFor();
  const selection = new URL(page.url()).searchParams;
  const catalogResult = await page.request.get('/api/v1/tutors?' + selection);
  assert.equal(catalogResult.status(),200);
  const expected = (await catalogResult.json()).data;
  const namesShown = () => results.evaluateAll(links => links.map(link => link.firstChild.textContent));
  assert.deepEqual(await namesShown(),expected.map(t => t.name));
  const canonical = selection.get('subject_id');
  const searchURL = page.url();
  for (const theme of ['light','dark']) {
    await setAppearance(page, theme);
    for (const width of [390,768,1024,1440,1920]) {
      await page.setViewportSize({width,height:900});
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));
      if (width === 390) {
        await page.getByRole('button', { name: /Change subject/ }).click();
        await program.waitFor();
        assert.equal(await program.inputValue(), selection.get('program_id'));
        await page.screenshot({path:join(output,'change-subject-'+theme+'.png'),animations:'disabled'});
        const audit = await auditPage(page);
        assert.deepEqual(audit.violations.map(v=>v.id),[]);
        await page.goBack();
        await results.first().waitFor();
        assert.equal(page.url(), searchURL);
      }
      if (width === 390 || width === 1440)
        await page.screenshot({path:join(output,'faculty-browse-'+theme+'-'+width+'.png')});
    }
  }
  await results.first().click();
  await page.getByRole('link',{name:/Back to search/}).waitFor();
  await page.goBack();
  await results.first().waitFor();
  assert.equal(page.url(),searchURL);
  await page.goForward();
  await page.getByRole('link',{name:/Back to search/}).click();
  await results.first().waitFor();
  assert.equal(page.url(),searchURL);
  await page.getByRole('button', { name: /Change subject/ }).click();
  await page.getByRole('button',{name:'Search by subject'}).click();
  await page.getByLabel('Subject',{exact:true}).fill('Software Engineering');
  const direct = page.getByRole('list',{name:'Matching subjects'}).getByRole('button',{name:/Software Engineering/});
  await direct.focus();
  await direct.press('Enter');
  await results.first().waitFor();
  assert.equal(new URL(page.url()).searchParams.get('subject_id'),canonical);
  const names = await namesShown();
  assert.ok(names.length > expected.length);
  assert.ok(expected.every(t => names.includes(t.name)));
  await page.getByRole('button', { name: /Change subject/ }).click();
  await page.getByRole('button', { name: 'Browse by faculty' }).click();
  await faculty.waitFor();
  assert.equal(await program.count(), 0);
  await faculty.selectOption({label:'Faculty of Humanities, Education and Social Sciences'});
  await page.getByLabel('Study level').selectOption('MASTER');
  await program.selectOption({label:'Master in Contemporary European History'});
  await subjects.getByRole('button',{name:/Software Engineering/}).click();
  await page.getByText('No tutors found',{exact:true}).waitFor();
  await page.getByRole('button', { name: /Change subject/ }).click();
  // One seeded program contains the full catalog, spanning two 25-subject pages.
  const largeProgram = 'f6000000-0000-4000-8000-000000000004';
  const faculties = (await (await page.request.get('/api/v1/faculties')).json()).data;
  for (const candidate of faculties) {
    const options = (await (await page.request.get('/api/v1/faculties/'+candidate.id+'/programs')).json()).data;
    if (options.some(p=>p.id === largeProgram)) {
      await faculty.selectOption(candidate.id);
      await program.selectOption(largeProgram);
      break;
    }
  }
  await subjects.getByRole('button').first().waitFor();
  const firstCount = await subjects.getByRole('button').count();
  await page.getByRole('button',{name:'Show more subjects'}).click();
  await subjects.getByRole('button').nth(firstCount).waitFor();
  assert.ok(await subjects.getByRole('button').count() > firstCount);
  console.log('Verified cross-faculty shared subject, restricted and university-wide results, keyboard selection and profile return.');
  return searchURL;
}
try {
  for (const [role, paths] of Object.entries(routes)) {
    if (engine !== chromium && role !== 'student') continue;
    const context = await browser.newContext({ baseURL: origin, viewport: { width: 1440, height: 960 } });
    const page = await context.newPage();
    await page.goto('/login');
    const login = page.getByRole('button', { name: 'Sign in with demo Keycloak' });
    await login.waitFor();
    if (role === 'student') await page.screenshot({ path: join(output, 'login.png') });
    if(checkLayouts && role==='student') await reviewLayout(page,'sign-in');
    await login.click();
    await page.getByLabel(/username|email/i).waitFor();
    assert.equal(new URL(page.url()).origin, 'http://127.0.0.1:8181');
    await page.getByLabel(/username|email/i).fill('tutti-demo-' + role);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: /sign in/i }).click();
    await page.getByRole('heading', { name: role === 'coordinator' ? 'Faculty reviews' : /Welcome,/ }).waitFor();
    for (const [i, route] of paths.entries()) {
      await page.goto(route);
      await page.waitForLoadState('networkidle');
      assert.equal(new URL(page.url()).pathname, new URL(route, origin).pathname);
      assert.ok(await page.locator('main h1').count());
      await page.screenshot({ path: join(output, role + '-' + i + '.png') });
      if(checkLayouts) {
        await reviewLayout(page,role+'-'+i);
        if(role==='student' && route.startsWith('/tutors/')) {
          await page.getByRole('button',{name:/^Book /}).and(page.locator(':enabled')).first().click();
          await reviewLayout(page,'booking');
        }
        if(role==='tutor' && route==='/tutor/availability') {
          await page.getByLabel('Show session reservations').check();
          await page.getByText('View calendar', { exact: true }).click();
          await page.getByLabel('Calendar view').selectOption('week');
          await reviewLayout(page,'tutor-week');
          await page.getByLabel('Calendar view').selectOption('day');
          await reviewLayout(page,'tutor-day');
        }
        if(role==='coordinator' && route==='/coordinator/tutors') {
          const detail=page.locator('main a[href^="/coordinator/tutors/"]').first();
          await detail.click();
          await page.getByRole('button', { name: 'Schedule', exact: true }).click();
          await page.getByRole('heading',{name:'Schedule',exact:true}).waitFor();
          await reviewLayout(page,'faculty-schedule');
        }
      }
    }
    let scopedSearch;
    if (role === 'student' && process.argv[2] !== 'baseline') {
      scopedSearch = await verifyAcademicBrowse(page);
      await page.goto('/sessions');
      await page.locator('details.session-options').filter({ has: page.locator('a[download]') }).first().locator('summary').click();
      const calendar = page.getByRole('link', {name:'Add to calendar'}).first();
      await calendar.waitFor();
      const download = page.waitForEvent('download');
      await calendar.click();
      await (await download).saveAs(join(output, 'participant.ics'));
      await page.goto('/tutors/f6000000-0000-4000-8000-000000000012');
      const view = page.getByLabel('Calendar view');
      for (const mode of ['week','day']) {
        await view.selectOption(mode);
        assert.ok(await page.getByLabel('Calendar date').inputValue());
        await page.screenshot({path:join(output,'calendar-'+mode+'.png')});
      }
      await page.goto('/tutors');
      for (const theme of ['dark', 'light', 'system']) {
        await setAppearance(page, theme);
        await page.reload();
        await page.getByRole('heading', { name: 'Find a tutor', exact: true }).waitFor();
        await page.getByRole('list', { name: 'Subjects in your program' }).waitFor();
        assert.equal(await page.locator('select[aria-label="Appearance"]').inputValue(), theme);
        for (const width of [360, 390, 768, 1024, 1440, 1920]) {
          await page.setViewportSize({ width, height: 900 });
          assert.ok(
            await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
            theme + ' at ' + width,
          );
          if ([390, 1440].includes(width)) await page.screenshot({ path: join(output, theme + '-' + width + '.png') });
        }
      }
    }
    if (role === 'coordinator' && process.argv[2] !== 'baseline') {
      await page.goto('/coordinator/tutors');
      await page.getByRole('table',{name:'Tutors'}).waitFor();
      for (const theme of ['light','dark']) {
        await setAppearance(page, theme);
        for (const width of [390,768,1024,1440,1920]) {
          await page.setViewportSize({width,height:900});
          assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));
          if (width === 390 || width === 1440)
            await page.screenshot({path:join(output,'directory-'+theme+'-'+width+'.png')});
        }
      }
      const report = await auditPage(page);
      assert.deepEqual(report.violations.map(v=>v.id),[]);
    }
    if (process.argv[2] !== 'baseline') {
      await page.goto(paths[0]);
      await setAppearance(page, 'dark');
      await page.setViewportSize({width:390,height:844});
      await page.waitForLoadState('networkidle');
      const report = await auditPage(page);
      for (const violation of report.violations) console.error(role, violation.id, violation.nodes.map(node=>node.target));
      assert.equal(report.violations.length, 0);
    }
    if (scopedSearch) {
      // Scan a fresh, directly restored results page with a stable phone viewport.
      const phone = await context.newPage();
      await phone.setViewportSize({width:390,height:844});
      await phone.goto(scopedSearch);
      await phone.locator('.tutor-results h3 a').first().waitFor();
      for (const theme of ['light','dark']) {
        await setAppearance(phone, theme);
        const report = await auditPage(phone);
        assert.deepEqual(report.violations.map(v=>v.id),[]);
      }
      await phone.close();
    }
    await context.close();
    console.log('Verified routes for ' + role);
  }
} catch (error) {
  process.exitCode = 1;
  // Limit diagnostics to the test location and assertion. Login calls can contain credentials.
  const frame = String(error.stack).split('\n').find(line => line.includes('rebuild-review.mjs:'));
  console.error('Visual review failed.',error.name,frame?.trim());
  if (error instanceof assert.AssertionError) console.error(error.message);

} finally {
  await browser.close();
}
