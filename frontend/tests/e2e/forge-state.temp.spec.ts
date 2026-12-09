import { chromium, expect, test } from '@playwright/test';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { approvedTutorWithFreeTime, verifiedStudent, loggedIn, bookWindow, registerViaApi, newStudent } from './backend';
import { testCatalog } from './env';
import { historicalAcceptedSession } from './history-fixture';
import { runSql } from './database';

test('production states, rendered pairs, zoom and keyboard review', async () => {
  test.setTimeout(120000);
  const c = testCatalog();
  const evidence = process.env.EVIDENCE!;
  const title = 'Mathematical Foundations of Distributed Systems and Concurrent Programming';
  runSql("UPDATE subjects SET name=:'title' WHERE id=:'id'", {title,id:c.subjectId});
  const start = new Date(Date.now() + 86400000);
  start.setHours(11,0,0,0);
  const teacher = await approvedTutorWithFreeTime('tutor', 'Review course exercises and prepare for exams.', 18, {startsAt:start,endsAt:new Date(+start + 5*3600000)});
  const learner = await verifiedStudent('learner');
  const tutor = await loggedIn(teacher.email, teacher.password);
  const api = await loggedIn(learner.email, learner.password);
  const {id} = await (await tutor.get('/api/v1/auth/me')).json();
  const {data} = await (await tutor.get('/api/v1/tutors/me/availability')).json();
  const ids = [];
  for (let h=0;h<3;h++) ids.push(await bookWindow(learner,id,data[0].id,new Date(+start+h*3600000).toISOString(),'Review practice exercises.'));
  expect((await tutor.post('/api/v1/tutors/me/session-requests/'+ids[1]+'/accept',{data:{meeting_link:'https://example.test/office-hours'}})).ok()).toBe(true);
  expect((await api.post('/api/v1/sessions/'+ids[2]+'/cancel',{data:{reason:'Exam date changed.'}})).ok()).toBe(true);
  const past = historicalAcceptedSession(ids[0],'Completed exercises.');
  expect((await tutor.post('/api/v1/tutors/me/sessions/'+past+'/complete')).ok()).toBe(true);
  await registerViaApi(newStudent('pending'));
  const staff = await loggedIn(c.coordinatorEmail,c.coordinatorPassword);
  const dir=mkdtempSync(join(tmpdir(),'tutti-browser-'));
  const extension=join(dir,'zoom');
  mkdirSync(extension);
  writeFileSync(join(extension,'manifest.json'), JSON.stringify({manifest_version:3,name:'Temporary zoom verifier',version:'1.0',permissions:['tabs'],background:{service_worker:'zoom.js'}}));
  writeFileSync(join(extension,'zoom.js'), 'chrome.runtime.onInstalled.addListener(() => {});');
  const ctx=await chromium.launchPersistentContext(join(dir,'profile'),{channel:'chromium',headless:true,viewport:{width:1440,height:960},args:['--window-size=1440,1000','--disable-extensions-except='+extension,'--load-extension='+extension]});
  try {
    const sw=ctx.serviceWorkers()[0] ?? await ctx.waitForEvent('serviceworker');
    const page=ctx.pages()[0];
    const base=process.env.E2E_BASE_URL!;
    await page.goto(base+'/login');
    await expect(page.getByRole('heading',{name:'Log in'})).toBeVisible();
    await expect(page.getByLabel('University email')).toHaveCount(0);
    const capture=async (label:string) => {
      await page.evaluate(()=>document.fonts.ready);
      await page.screenshot({path:join(evidence,'production-'+label+'.png')});
    };
    await capture('public-login');
    const rows: unknown[]=[];
    async function pair(label:string, selector:string, prop='color') {
      rows.push(await page.locator(selector).first().evaluate((el,{label,prop})=>{
        const fg=getComputedStyle(el).getPropertyValue(prop);
        let parent:Element|null=el;
        let bg='rgba(0, 0, 0, 0)';
        while(parent && bg==='rgba(0, 0, 0, 0)'){bg=getComputedStyle(parent).backgroundColor;parent=parent.parentElement;}
        const luminance=(value:string)=> (value.match(/[\d.]+/g)??[]).slice(0,3).map(Number).map(c=>c/255<=.04045?c/255/12.92:((c/255+.055)/1.055)**2.4).reduce((a,c,i)=>a+c*[.2126,.7152,.0722][i],0);
        const [low,high]=[luminance(bg),luminance(fg)].sort((a,b)=>a-b);
        return {label,fg,bg,ratio:Number(((high+.05)/(low+.05)).toFixed(2))};
      },{label,prop}));
    }
    await pair('Primary action','.sso-button');
    await pair('Header link','.app-header__nav a');
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link',{name:'Skip to content'})).toBeFocused();
    await page.keyboard.press('Tab');
    await pair('Header keyboard focus against navigation','.app-header__brand','outline-color');
    await ctx.addCookies((await api.storageState()).cookies);
    await page.goto(base+'/tutors?subject_id='+c.subjectId);
    await expect(page.getByRole('link',{name:'View availability for '+teacher.name})).toBeVisible();
    await pair('Secondary text on white','.card__meta');
    const link=page.getByRole('link',{name:'View availability for '+teacher.name});
    await link.hover();
    await page.waitForTimeout(170);
    await pair('Result action hover','.tutor-result__link');
    await page.goto(base+'/calendar');
    await page.getByLabel('Calendar view').selectOption('Agenda');
    await expect(page.getByRole('button',{name:/Pending request/})).toBeVisible();
    await capture('student-calendar-agenda');
    for (const cat of ['pending','confirmed','cancelled']) await pair('Agenda '+cat,'.calendar-agenda__event[data-category="'+cat+'"]');
    await page.getByLabel('Calendar view').selectOption('Week');
    await capture('student-calendar-week');
    await page.getByLabel('Calendar view').selectOption('Month');
    await expect(page.locator('.calendar-month__event[data-category="completed"]').first()).toBeVisible();
    await pair('Completed event','.calendar-month__event[data-category="completed"]');
    await pair('Today marker','.calendar-date[aria-current="date"]');
    await capture('student-calendar-month');
    await page.goto(base+'/tutors/'+id+'/calendar?subject_id='+c.subjectId+'&when='+encodeURIComponent(start.toISOString()));
    await page.getByLabel('Calendar view').selectOption('Day');
    await page.locator('.calendar-event[data-category="availability"]').first().click();
    const modal=page.getByRole('dialog');
    await expect(modal).toBeVisible();
    await modal.getByLabel('What do you need help with?').fill('Keep this draft when I change time.');
    await modal.getByRole('button',{name:'Choose another time'}).click();
    const opener=page.locator('.calendar-event[data-category="availability"]').first();
    await expect(opener).toBeFocused();
    await opener.click();
    await expect(modal.getByLabel('What do you need help with?')).toHaveValue('Keep this draft when I change time.');
    await capture('student-calendar-request');
    await page.keyboard.press('Escape');
    await expect(opener).toBeFocused();
    await ctx.clearCookies();
    await ctx.addCookies((await staff.storageState()).cookies);
    await page.goto(base+'/coordinator/verifications');
    await page.locator('.coord-queue a').first().click();
    await expect(page.getByRole('heading',{level:1})).toBeVisible();
    await capture('coordinator-verification-detail');
    await ctx.clearCookies();
    await ctx.addCookies((await api.storageState()).cookies);
    await page.goto(base+'/tutors/'+id+'?subject_id='+c.subjectId);
    await expect(page.getByRole('button',{name:/^Book /}).first()).toBeVisible();
    const zoomResults=[];
    for(const factor of [2,4]) {
      await sw.evaluate(async factor=>{
        // Chrome extension API inside the temporary zoom verifier.
        const ext=(globalThis as unknown as {chrome:{tabs:{query:(q:object)=>Promise<{id:number}[]>;setZoom:(id:number,f:number)=>Promise<void>}}}).chrome;
        const [tab]=await ext.tabs.query({active:true,lastFocusedWindow:true});
        await ext.tabs.setZoom(tab.id,factor);
      },factor);
      await expect.poll(()=>page.evaluate(()=>devicePixelRatio)).toBe(factor);
      const sizes=await page.evaluate(()=>({inner:innerWidth,layout:document.documentElement.scrollWidth,ratio:devicePixelRatio}));
      expect(sizes.layout).toBeLessThanOrEqual(sizes.inner);
      zoomResults.push(sizes);
      await capture('student-profile-zoom-'+(factor*100));
    }
    writeFileSync(join(evidence,'rendered-measurements.json'),JSON.stringify({pairs:rows,zoom:zoomResults},null,2));
  } finally {await ctx.close();await api.dispose();await staff.dispose();await tutor.dispose();}
});
