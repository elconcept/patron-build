import { chromium } from 'playwright-core';
import { randomBytes } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import assert from 'node:assert/strict';
import { accounts, loopback } from '../../runtime/accounts.mjs';
import { browserNetwork, origins } from './origin.mjs';
import { verifyCase } from './cases.mjs';

// Opening the template picker also fetches the details of every existing case.
// Check the browser's own gateway before opening a form. Never retry a write.
export async function waitForCapacity(config,token,minimum,request=fetch,sleep=delay) {
  const url = loopback(config.SUPABASE_PORT || '8800') + '/backend/user/profile';
  for (let attempt=0;attempt<2;attempt++) {
    const response = await request(url,{redirect:'error',headers:{authorization:'Bearer ' + token},
      signal:AbortSignal.timeout(15000)});
    await response.body?.cancel();
    const remaining = response.headers.get('ratelimit-remaining');
    assert.ok(/^\d+$/.test(remaining ?? '') && [200,429].includes(response.status),'Unknown rate limit');
    if (response.status === 200 && Number(remaining) >= minimum) return;
    const reset = response.headers.get('ratelimit-reset');
    assert.ok(!attempt && /^\d+$/.test(reset ?? '') && Number(reset) <= 900,'Insufficient request budget');
    console.log('Waiting for Patron browser request limit to reset in ' + reset + ' s');
    await sleep((Number(reset)+1)*1000);
  }
}

export async function createCase(config,checkPage) {
  const {ui,services} = origins(config);
  const network = await browserNetwork(config);
  let browser, stage = 'initialization';
  try {
    const {PATH,HOME,LD_LIBRARY_PATH} = process.env;
    browser = await chromium.launch({
      ...network.options,
      env: {PATH,HOME,LD_LIBRARY_PATH},
      headless: true,
      handleSIGINT: false,
      handleSIGTERM: false,
    });
    const context = await browser.newContext({locale:'pl-PL',serviceWorkers:'block'});
    await context.route('**/*',route => {
      const {origin} = new URL(route.request().url());
      return [ui,services].includes(origin) ? route.continue() : route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(25000);
    const response = (method,path) => page.waitForResponse(r =>
      r.request().method() === method && new URL(r.url()).origin === services && new URL(r.url()).pathname === path);
    stage = 'login form';
    await page.goto(ui + '/login');
    await page.locator('#email').fill(config.PATRON_ADMIN_EMAIL);
    await page.locator('#password').fill(config.PATRON_ADMIN_PASSWORD);
    stage = 'password login';
    const [signIn] = await Promise.all([response('POST','/auth/v1/token'),
      page.locator('form button[type=submit]').click()]);
    assert.equal(signIn.status(),200);
    const session = await signIn.json();
    assert.ok(session.access_token && session.user?.email === config.PATRON_ADMIN_EMAIL);
    await page.waitForURL(ui + '/assistant');
    console.log('Browser signed in via Supabase');
    if (checkPage) {
      stage = 'checking built-in tabular templates';
      await checkPage(page,config,session.access_token);
    }
    stage = 'case form';
    await waitForCapacity(config,session.access_token,30);
    await page.goto(ui + '/projects?new=1');
    const suffix = randomBytes(5).toString('hex');
    const name = 'Próba najmu ' + suffix;
    const number = 'E2E-' + suffix;
    await page.getByPlaceholder('Nazwa sprawy',{exact:true}).fill(name);
    await page.getByPlaceholder('Dodaj numer sprawy…',{exact:true}).fill(number);
    stage = 'saving case';
    const [created] = await Promise.all([response('POST','/backend/projects'),
      page.getByRole('button',{name:'Załóż sprawę',exact:true}).click()]);
    assert.equal(created.status(),201);
    const {id} = await created.json();
    assert.match(id,/^[a-f0-9-]{36}$/);
    stage = 'opening case';
    await page.waitForURL(ui + '/projects/' + id);
    const visible = text => page.getByText(text,{exact:false}).filter({visible:true}).first()
      .waitFor({state:'visible'});
    await visible(number);
    stage = 'reloading case';
    const [reloaded] = await Promise.all([response('GET','/backend/projects/' + id),page.reload()]);
    stage = 'reading case after reload';
    assert.equal(reloaded.status(),200);
    assert.ok((await reloaded.json()).name === name);
    stage = 'checking visible case name';
    await visible(name);
    stage = 'checking visible case number';
    await visible(number);
    stage = 'cross-checking API';
    const item = {id,name,number};
    await verifyCase(accounts(config).api(session.access_token),item);
    console.log('Case persisted across reload and matched the list and details API');
    return item;
  } catch {
    // Playwright errors can include credentials passed to fill(), or DOM contents.
    throw new Error('Browser check failed while ' + stage);
  } finally {
    try { await browser?.close(); } finally { await network.close(); }
  }
}
