// One HTTPS origin on the isolated Actions runner. No connection to a real tunnel.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { X509Certificate, createHash, randomBytes } from 'node:crypto';
import { createServer } from 'node:https';
import { request } from 'node:http';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const { SITE_URL: origin, PATRON_ADMIN_EMAIL: email, PATRON_ADMIN_PASSWORD: password } = process.env;
const host = new URL(origin).hostname;
const dir = mkdtempSync(join(tmpdir(), 'patron-tls-'));
const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8', stdio: 'pipe' }).trim();
const compose = (...args) => docker('compose', ...args);
const web = compose('ps','-q','patron-web');
let ip = docker('inspect','-f','{{ (index .NetworkSettings.Networks "cf_edge_apps").IPAddress }}', web);
const gateway = () => 'http://' + ip + ':8080';
assert.match(ip, /^\d+\.\d+\.\d+\.\d+$/);
execFileSync('openssl', ['req','-x509','-newkey','ec','-pkeyopt','ec_paramgen_curve:prime256v1',
  '-nodes','-days','1','-subj','/CN=Patron CI','-addext','subjectAltName=DNS:' + host,
  '-keyout','key','-out','cert'], {cwd: dir, stdio: 'ignore'});
const cert = readFileSync(join(dir,'cert'));
const pin = createHash('sha256').update(new X509Certificate(cert).publicKey.export({type:'spki',format:'der'})).digest('base64');
const proxy = createServer({cert, key:readFileSync(join(dir,'key'))}, (req,res) => {
  if (req.headers.host !== host || req.socket.servername !== host) return res.writeHead(403).end();
  const upstream = request({hostname:ip,port:8080,method:req.method,path:req.url,headers:req.headers}, r => {
    res.writeHead(r.statusCode,r.headers);
    r.on('error', () => res.destroy()).pipe(res);
  });
  upstream.on('error', () => res.destroy());
  req.pipe(upstream);
});
proxy.listen(0,'127.0.0.1');
await once(proxy,'listening');
let browser, stage = 'starting Chromium';
try {
  browser = await chromium.launch({executablePath: '/usr/bin/google-chrome', args:[
    '--disable-quic','--no-proxy-server','--ignore-certificate-errors-spki-list=' + pin,
    '--host-resolver-rules=MAP ' + host + ':443 127.0.0.1:' + proxy.address().port + ', MAP * ~NOTFOUND',
  ]});
  const context = await browser.newContext({locale:'pl-PL',serviceWorkers:'block'});
  await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  const page = await context.newPage();
  const response = (method,path) => page.waitForResponse(r => r.request().method() === method &&
    new URL(r.url()).origin === origin && new URL(r.url()).pathname === path);
  stage = 'opening Patron login';
  await page.goto(origin + '/login');
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(password);
  stage = 'Supabase sign-in';
  const [login] = await Promise.all([response('POST','/auth/v1/token'),page.locator('form button[type=submit]').click()]);
  assert.equal(login.status(), 200);
  const {access_token: token, user} = await login.json();
  const apikey = await login.request().headerValue('apikey');
  assert.ok(token);
  await page.waitForURL(origin + '/assistant');
  console.log('Chromium signed in through the web gateway and Supabase Auth.');
  const api = async (path, code = 200, body) => {
    const result = await fetch(gateway() + '/backend' + path, {redirect:'error',
      headers:{authorization:'Bearer ' + token,origin}, method: body ? 'POST' : 'GET', body,
      signal: AbortSignal.timeout(120000)});
    assert.equal(result.status, code);
    return result;
  };
  stage = 'operator profile, MCP and skills';
  await api('/user/profile');
  assert.equal((await fetch(gateway() + '/backend/user/profile')).status,401);
  const {connectors} = await (await api('/connectors')).json();
  const {builtin} = await (await api('/skills')).json();
  assert.ok(builtin.length >= 3);
  assert.ok(connectors.length >= 7);
  console.log('Patron exposes',builtin.length,'built-in skills and',connectors.length,'connector entries.');
  stage = 'creating a case in Chromium';
  await page.goto(origin + '/projects?new=1');
  await page.getByPlaceholder('Nazwa sprawy',{exact:true}).fill('Sprawa syntetyczna');
  await page.getByPlaceholder('Dodaj numer sprawy…',{exact:true}).fill('CI-079');
  const [saved] = await Promise.all([response('POST','/backend/projects'),
    page.getByRole('button',{name:'Załóż sprawę',exact:true}).click()]);
  assert.equal(saved.status(),201);
  const {id} = await saved.json();
  await page.waitForURL(origin + '/projects/' + id);
  console.log('Case created in the Patron interface.');
  stage = 'uploading the synthetic PDF';
  const fixture = await context.newPage();
  await fixture.setContent('<h1>Patron CI 079</h1><p>Dokument testowy. Przedmiot najmu i termin zaplaty ustalono w umowie.</p>');
  const pdf = await fixture.pdf();
  const form = new FormData();
  form.set('file', new Blob([pdf], {type:'application/pdf'}), 'test.pdf');
  const document = await (await api('/projects/' + id + '/documents',201,form)).json();
  assert.equal(document.project_id,id);
  assert.equal(document.status,'ready');
  const preview = async () => {
    const res = await api('/single-documents/' + document.id + '/display');
    assert.ok(Buffer.from(await res.arrayBuffer()).equals(pdf));
  };
  stage = 'reading PDF from MinIO through Patron';
  await preview();
  console.log('MinIO stored and returned the original PDF through the Patron preview API.');
  stage = 'confirming the document index in PostgreSQL';
  assert.match(document.id,/^[0-9a-f-]{36}$/);
  for (let i=0; i<90; i++) {
    const count = compose('exec','-T','db','psql','-XAt','-U','postgres','-c',
      "select count(*) from public.doc_chunks where document_id='" + document.id + "' and extensions.vector_dims(embedding)=384");
    if (Number(count)>0) break;
    if (i===89) throw Error('Index not ready');
    await delay(1000);
  }
  console.log('PostgreSQL contains a 384-dimensional document vector.');
  stage = 'restarting the stack on the same volumes';
  compose('down','--timeout','15');
  // The initial password can become stale in Portainer. A redeploy must
  // neither reset the stored operator nor require that password to match.
  process.env.PATRON_ADMIN_PASSWORD = randomBytes(24).toString('hex');
  compose('up','--pull','never','--no-build','-d','--wait','--wait-timeout','420');
  ip = docker('inspect','-f','{{ (index .NetworkSettings.Networks "cf_edge_apps").IPAddress }}',compose('ps','-q','patron-web'));
  assert.match(ip,/^\d+\.\d+\.\d+\.\d+$/);
  stage = 'checking persisted session, case and PDF after recreation';
  const item = await (await api('/projects/' + id)).json();
  assert.equal(item.cm_number,'CI-079');
  await preview();
  await page.reload();
  await page.getByText('CI-079',{exact:false}).first().waitFor({state:'visible'});
  console.log('Session, case and PDF survived recreation of the containers.');
  stage = 'checking the stored operator password after the stack variable changed';
  assert.ok(apikey);
  const signIn = await fetch(gateway() + '/auth/v1/token?grant_type=password', {
    method:'POST', redirect:'error', signal:AbortSignal.timeout(15000),
    headers:{apikey, 'content-type':'application/json'}, body: JSON.stringify({email,password}),
  });
  assert.equal(signIn.status,200);
  assert.equal((await signIn.json()).user.id,user.id);
  console.log('Supabase retained the original account and password after the stack variable changed.');
} catch (error) {
  console.error('Failed during ' + stage, error.name, typeof error.actual === 'number' ? 'HTTP ' + error.actual : '',
    error.message.match(/net::[A-Z_]+|ECONNREFUSED|ECONNRESET|ENOTFOUND|Timeout [0-9]+ms|executable doesn't exist|Index not ready|not found|unhealthy/i)?.[0] ?? '');
  process.exitCode = 1;
} finally {
  await browser?.close();
  proxy.closeAllConnections();
  proxy.close();
  rmSync(dir,{recursive:true,force:true});
}
