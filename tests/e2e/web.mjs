import { chromium } from 'playwright-core';
import { randomBytes } from 'node:crypto';
import assert from 'node:assert/strict';
import { accounts, loopback } from '../../runtime/accounts.mjs';
import { verifyCase } from './cases.mjs';

export async function createCase(config) {
  const ui = loopback(config.FRONTEND_PORT || '3100');
  const services = loopback(config.SUPABASE_PORT || '8800');
  if (config.FRONTEND_URL !== ui || config.NEXT_PUBLIC_SUPABASE_URL !== services ||
      config.NEXT_PUBLIC_API_BASE_URL !== services + '/backend') {
    throw new Error('Expected isolated test origins');
  }
  const browser = await chromium.launch({env:{PATH:process.env.PATH,HOME:process.env.HOME,LD_LIBRARY_PATH:process.env.LD_LIBRARY_PATH},headless:true});
  let stage = 'initialization';
  try {
    const context = await browser.newContext({locale:'pl-PL',serviceWorkers:'block'});
    await context.route('**/*',route => {
      const {origin} = new URL(route.request().url());
      return [ui,services].includes(origin) ? route.continue() : route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(25000);
    const response = (method,path) => page.waitForResponse(r =>
      r.request().method() === method && new URL(r.url()).pathname === path);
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
    stage = 'case form';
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
  } finally { await browser.close(); }
}
