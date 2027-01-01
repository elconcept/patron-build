// Unified greenfield E2E runner for compose.yaml on GitHub Actions.
// Each scenario runs independently on its own VM and saves synthetic UI screenshots.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { X509Certificate, createHash, randomBytes } from 'node:crypto';
import { createServer as createHttpsServer } from 'node:https';
import { createServer as createHttpServer, request as httpRequest } from 'node:http';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { uploadPdf, checkDownload, removePdf } from './ui-files.mjs';
import { runChat } from './ui-chat.mjs';
import { checkOcr, checkMcp } from './check-engines.mjs';
import { verifyDocx } from './docx.mjs';
import { verifySkills } from './skills.mjs';

const scenario = process.argv[2];
assert.ok(scenario, 'Usage: node tests/e2e/ci-runner.mjs <scenario>');

const origin = process.env.PATRON_PUBLIC_URL;
assert.ok(origin, 'PATRON_PUBLIC_URL is required');
const host = new URL(origin).hostname;
const email = process.env.PATRON_ADMIN_EMAIL || 'admin@patron.local';
const edgeNetwork = process.env.PATRON_EDGE_NETWORK || 'cf_edge_apps';
const projectName = process.env.COMPOSE_PROJECT_NAME || '';
const screenshotDir = resolve(process.env.E2E_SCREENSHOT_DIR || 'screenshots');
const resultFile = process.env.E2E_RESULT_FILE || '';
const label = process.env.E2E_SCENARIO_LABEL || scenario;
const startTime = Date.now();

mkdirSync(screenshotDir, { recursive: true });

const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8', stdio: 'pipe', maxBuffer: 32 * 1024 * 1024 }).trim();
const compose = (...args) => docker('compose', ...args);
const pipe = (input, ...args) => {
  try {
    return execFileSync('docker', ['compose', ...args], {
      input, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], maxBuffer: 32 * 1024 * 1024,
    }).trim();
  } catch (err) {
    const out = String(err.stdout || '').trim().slice(0, 300);
    const eout = String(err.stderr || '').trim().slice(0, 300);
    throw new Error(`${err.message}${out ? ' | stdout=' + out : ''}${eout ? ' | stderr=' + eout : ''}`);
  }
};

const instance = { e2e: true, compose, pipe, config: {} };

function sanitize(value) {
  let text = String(value ?? '');
  if (origin) text = text.replaceAll(origin, '<ORIGIN>');
  if (host) text = text.replaceAll(host, '<HOST>');
  if (password) text = text.replaceAll(password, '<PASSWORD>');
  return text.slice(0, 300);
}

function readGeneratedEnv() {
  const cfg = JSON.parse(compose('config', '--format', 'json'));
  const setupImage = cfg.services?.prepare?.image;
  const project = projectName || cfg.name;
  assert.ok(setupImage && project, 'Cannot locate setup image or compose project name');
  const raw = docker('run', '--rm', '--entrypoint', 'sh', '-v', `${project}_install:/state:ro`, setupImage, '-c', 'cat /state/.env');
  const map = {};
  for (const line of raw.split(/\r?\n/)) {
    const idx = line.indexOf('=');
    if (idx > 0) map[line.slice(0, idx)] = line.slice(idx + 1);
  }
  return map;
}

let password = process.env.PATRON_ADMIN_PASSWORD || '';
if (!password) {
  const generated = readGeneratedEnv();
  assert.ok(generated.PATRON_ADMIN_PASSWORD && generated.PATRON_ADMIN_PASSWORD.length >= 32,
    'Auto-generated PATRON_ADMIN_PASSWORD missing or too short in /state/.env');
  password = generated.PATRON_ADMIN_PASSWORD;
  console.log('Loaded auto-generated operator password from install volume .env (length ' + password.length + ').');
}

function webIp() {
  const id = compose('ps', '-q', 'patron-web');
  assert.ok(id, 'patron-web container not running');
  const raw = docker('inspect', '-f', `{{ (index .NetworkSettings.Networks "${edgeNetwork}").IPAddress }}`, id);
  assert.match(raw, /^\d+\.\d+\.\d+\.\d+$/, `Invalid patron-web IP on ${edgeNetwork}`);
  return raw;
}

let ip = webIp();
const gateway = () => `http://${ip}:8080`;

// Self-signed TLS proxy pinned by SPKI so Chromium visits the exact configured HTTPS origin locally.
const tlsDir = mkdtempSync(join(tmpdir(), 'patron-tls-'));
execFileSync('openssl', [
  'req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1',
  '-nodes', '-days', '1', '-subj', '/CN=Patron CI', '-addext', 'subjectAltName=DNS:' + host,
  '-keyout', 'key', '-out', 'cert',
], { cwd: tlsDir, stdio: 'ignore' });
const cert = readFileSync(join(tlsDir, 'cert'));
const pin = createHash('sha256')
  .update(new X509Certificate(cert).publicKey.export({ type: 'spki', format: 'der' }))
  .digest('base64');

const httpsProxy = createHttpsServer({ cert, key: readFileSync(join(tlsDir, 'key')) }, (req, res) => {
  if (req.headers.host !== host || req.socket.servername !== host) return res.writeHead(403).end();
  const upstream = httpRequest({ hostname: ip, port: 8080, method: req.method, path: req.url, headers: req.headers }, r => {
    res.writeHead(r.statusCode, r.headers);
    r.on('error', () => res.destroy()).pipe(res);
  });
  upstream.on('error', () => res.destroy());
  req.pipe(upstream);
});

// Plain loopback forwarders for legacy modules (docx.mjs / skills.mjs) using runtime/accounts.mjs.
const forward = (prefix = '') => createHttpServer((req, res) => {
  const upstream = httpRequest({ hostname: ip, port: 8080, method: req.method, path: prefix + req.url, headers: req.headers }, r => {
    res.writeHead(r.statusCode, r.headers);
    r.on('error', () => res.destroy()).pipe(res);
  });
  upstream.on('error', () => res.destroy());
  req.pipe(upstream);
});
const gwForwarder = forward('');
const backendForwarder = forward('/backend');

await Promise.all([
  new Promise(r => { httpsProxy.listen(0, '127.0.0.1', r); }),
  new Promise(r => { gwForwarder.listen(0, '127.0.0.1', r); }),
  new Promise(r => { backendForwarder.listen(0, '127.0.0.1', r); }),
]);

const screenshots = [];
const notes = [];
const browserErrors = [];
let browser;
let status = 'fail';
let failureMessage = '';

try {
  browser = await chromium.launch({
    executablePath: '/usr/bin/google-chrome',
    args: [
      '--disable-quic',
      '--no-proxy-server',
      '--ignore-certificate-errors-spki-list=' + pin,
      `--host-resolver-rules=MAP ${host}:443 127.0.0.1:${httpsProxy.address().port}, MAP * ~NOTFOUND`,
    ],
  });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: 'pl-PL',
    serviceWorkers: 'block',
    acceptDownloads: true,
  });
  await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  const page = await context.newPage();

  const requestLog = [];
  const upstreamNotices = [];
  const knownUpstream = (statusCode, rawUrl) => {
    let path = '';
    try { path = new URL(rawUrl).pathname; } catch { return null; }
    if (statusCode === 401 && /^\/backend\/api\/(?:config\/egress|security\/mcp-status|packs\/updates)$/.test(path)) {
      return `upstream 401 ${path}`;
    }
    if (statusCode === 500 && /^\/backend\/chat\/[0-9a-f-]{36}\/generate-title$/.test(path)) {
      return `upstream 500 /backend/chat/:id/generate-title`;
    }
    return null;
  };
  page.on('pageerror', err => browserErrors.push(`pageerror: ${sanitize(err.message)}`));
  page.on('console', msg => {
    if (msg.type() === 'error') {
      const txt = msg.text();
      if (/favicon\.ico|ERR_FAILED/.test(txt)) return;
      const statusMatch = txt.match(/status of (401|500)\b/);
      const locUrl = msg.location()?.url || '';
      if (statusMatch) {
        const known = knownUpstream(Number(statusMatch[1]), locUrl);
        if (known) {
          upstreamNotices.push(known);
          return;
        }
      }
      let locPath = '';
      try { if (locUrl) locPath = ' @ ' + new URL(locUrl).pathname; } catch {}
      browserErrors.push(`console.error: ${sanitize(txt)}${locPath}`);
    }
  });
  page.on('requestfailed', req => {
    let target = '';
    try { const u = new URL(req.url()); target = `${u.protocol}//${u.host}${u.pathname}`; } catch {}
    if (target.includes(host)) target = target.replaceAll(host, '<HOST>');
    const msg = `requestfailed ${req.method()} ${target} (${req.failure()?.errorText || 'unknown'})`;
    requestLog.push(msg);
    console.log(msg);
  });
  page.on('response', res => {
    let path = '';
    let sameOrigin = false;
    try { const u = new URL(res.url()); path = u.pathname; sameOrigin = u.origin === origin; } catch {}
    if (res.status() === 401 || res.status() >= 500) {
      const known = knownUpstream(res.status(), res.url());
      if (known) {
        upstreamNotices.push(known);
        return;
      }
      const msg = `HTTP ${res.status()} ${sameOrigin ? '' : '<EXT>'}${path}`;
      requestLog.push(msg);
      if (res.status() >= 500) browserErrors.push(msg);
    }
  });
  context.on('page', popup => {
    popup.on('requestfailed', req => {
      let target = '';
      try { const u = new URL(req.url()); target = `${u.protocol}//${u.host}${u.pathname}`; } catch {}
      const msg = `popup requestfailed ${req.method()} ${target.replaceAll(host, '<HOST>')} (${req.failure()?.errorText || 'unknown'})`;
      requestLog.push(msg);
      console.log(msg);
    });
  });

  const shot = async slug => {
    const file = `${scenario}-${slug}.png`;
    await page.screenshot({ path: join(screenshotDir, file), fullPage: false });
    screenshots.push(file);
    console.log(`Saved screenshot ${file}`);
  };

  const waitResp = (method, path) => page.waitForResponse(r =>
    r.request().method() === method && new URL(r.url()).origin === origin && new URL(r.url()).pathname === path,
  { timeout: 60000 });

  // Authenticate via real /login form (never screenshot credentials).
  await page.goto(origin + '/login');
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(password);
  const [loginRes] = await Promise.all([
    waitResp('POST', '/auth/v1/token'),
    page.locator('form button[type=submit]').click(),
  ]);
  assert.equal(loginRes.status(), 200, `Login HTTP ${loginRes.status()}`);
  const { access_token: token, user } = await loginRes.json();
  const apikey = await loginRes.request().headerValue('apikey');
  assert.ok(token && apikey, 'Missing session token or apikey');
  await page.waitForURL(origin + '/assistant', { timeout: 30000 });

  instance.config = {
    SUPABASE_PORT: String(gwForwarder.address().port),
    BACKEND_PORT: String(backendForwarder.address().port),
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY: apikey,
    PATRON_ADMIN_EMAIL: email,
    PATRON_ADMIN_PASSWORD: password,
  };

  const api = async (path, code = 200, body, method) => {
    const isJson = body && !(body instanceof FormData);
    const res = await fetch(gateway() + '/backend' + path, {
      redirect: 'error',
      method: method || (body ? 'POST' : 'GET'),
      headers: {
        authorization: 'Bearer ' + token,
        origin,
        ...(isJson ? { 'content-type': 'application/json' } : {}),
      },
      body: isJson ? JSON.stringify(body) : body,
      signal: AbortSignal.timeout(120000),
    });
    assert.equal(res.status, code, `${method || (body ? 'POST' : 'GET')} ${path} returned HTTP ${res.status}`);
    return res;
  };

  const createCase = async (name, number) => {
    await page.goto(origin + '/projects?new=1');
    await page.getByPlaceholder('Nazwa sprawy', { exact: true }).fill(name);
    await page.getByPlaceholder('Dodaj numer sprawy…', { exact: true }).fill(number);
    const [saved] = await Promise.all([
      waitResp('POST', '/backend/projects'),
      page.getByRole('button', { name: 'Załóż sprawę', exact: true }).click(),
    ]);
    assert.equal(saved.status(), 201, `Create case HTTP ${saved.status()}`);
    const { id } = await saved.json();
    await page.waitForURL(origin + '/projects/' + id, { timeout: 30000 });
    return { id, name, number };
  };

  const makePdf = async html => {
    const tab = await context.newPage();
    try {
      await tab.setContent(html);
      return await tab.pdf();
    } finally {
      await tab.close();
    }
  };

  const waitForIndex = async docId => {
    assert.match(docId, /^[0-9a-f-]{36}$/);
    for (let i = 0; i < 90; i++) {
      const count = compose('exec', '-T', 'db', 'psql', '-XAt', '-U', 'postgres', '-c',
        `select count(*) from public.doc_chunks where document_id='${docId}' and extensions.vector_dims(embedding)=384`);
      if (Number(count) > 0) return;
      await delay(1000);
    }
    throw new Error('Timeout waiting for 384D index in PostgreSQL');
  };

  const waitForBackendHealthy = async () => {
    for (let i = 0; i < 60; i++) {
      try {
        const res = await fetch(gateway() + '/backend/health', { signal: AbortSignal.timeout(5000) });
        if (res.ok) return;
      } catch {}
      await delay(2000);
    }
    throw new Error('Backend did not return healthy after restart');
  };

  switch (scenario) {
    case 'bootstrap-auth': {
      assert.ok(!process.env.PATRON_ADMIN_PASSWORD, 'bootstrap-auth must run without PATRON_ADMIN_PASSWORD env');
      await shot('assistant');
      const item = await createCase('Sprawa startowa', 'CI-BOOT');
      const pdf = await makePdf('<h1>Patron Boot</h1><p>Syntetyczny dokument testowy.</p>');
      const form = new FormData();
      form.set('file', new Blob([pdf], { type: 'application/pdf' }), 'boot.pdf');
      const doc = await (await api(`/projects/${item.id}/documents`, 201, form)).json();
      await waitForIndex(doc.id);
      compose('down', '--timeout', '15');
      process.env.PATRON_ADMIN_PASSWORD = randomBytes(24).toString('hex');
      compose('up', '--pull', 'never', '--no-build', '-d', '--wait', '--wait-timeout', '420');
      ip = webIp();
      const preview = await api(`/single-documents/${doc.id}/display`);
      assert.ok(Buffer.from(await preview.arrayBuffer()).equals(pdf), 'PDF mismatch after restart');
      await page.reload();
      await page.getByText('CI-BOOT', { exact: false }).first().waitFor({ state: 'visible', timeout: 30000 });
      await shot('after-restart');
      const signIn = await fetch(gateway() + '/auth/v1/token?grant_type=password', {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000),
        headers: { apikey, 'content-type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      assert.equal(signIn.status, 200, 'Original generated password stopped working after restart');
      assert.equal((await signIn.json()).user.id, user.id);
      notes.push('Auto-generated password in /state/.env verified; survived restart with changed env');
      break;
    }

    case 'case-files': {
      const item = await createCase('Sprawa akt', 'CI-FILES');
      const pdf = await makePdf('<h1>Patron Akta</h1><p>Karta akt do uploadu, podgladu i usuniecia.</p>');
      const doc = await uploadPdf({ page, origin, item, pdf, shot });
      await removePdf({ page, origin, item, document: doc, shot, api });
      await api(`/projects/${item.id}`, 204, undefined, 'DELETE');
      const list = await (await api('/projects')).json();
      assert.ok(!list.some(p => p.id === item.id), 'Deleted case still present in GET /projects');
      notes.push('Create case, upload PDF, preview, delete PDF and delete case passed');
      break;
    }

    case 'pdf-download': {
      const item = await createCase('Sprawa pobierania', 'CI-DL');
      const pdf = await makePdf('<h1>Patron Download</h1><p>Test pobierania PDF przez przegladarke.</p>');
      const doc = await uploadPdf({ page, origin, item, pdf, shot: async () => {} });
      try {
        const meta = await (await api(`/single-documents/${doc.id}/url`)).json();
        const u = new URL(meta.url);
        const signedOrigin = `${u.protocol}//${u.host}`;
        console.log(`Signed download URL host: ${signedOrigin}`);
        notes.push(`Signed URL points to ${signedOrigin}`);
      } catch (err) {
        notes.push(`Could not inspect signed URL host (${err.message})`);
      }
      const { size } = await checkDownload({ page, origin, item, document: doc, pdf, shot });
      notes.push(`Browser downloaded ${size} bytes matching uploaded PDF`);
      break;
    }

    case 'chat-main': {
      const res = await runChat({ page, origin, item: null, document: null, shot, api, compose });
      notes.push(`Main assistant OpenRouter chat ${res.chatId.slice(0, 8)} returned 425`);
      break;
    }

    case 'chat-case': {
      const item = await createCase('Sprawa rozmowy', 'CI-CHAT');
      const pdf = await makePdf('<h1>Dokument testowy</h1><p>PATRON 76983. Miesięczna wpłata czynszu wynosi 4287 zł.</p>');
      const doc = await uploadPdf({ page, origin, item, pdf, shot: async () => {} });
      await waitForIndex(doc.id);
      const res = await runChat({ page, origin, item, document: doc, shot, api, compose });
      notes.push(`Case OpenRouter chat ${res.chatId.slice(0, 8)} read uploaded PDF (76983, 4287)`);
      break;
    }

    case 'docx-skills': {
      const item = await createCase('Sprawa DOCX', 'CI-DOCX');
      const docx = await verifyDocx(instance, item);
      await page.goto(`${origin}/projects/${item.id}`);
      await page.getByText(docx.filename, { exact: false }).first().waitFor({ state: 'visible', timeout: 30000 });
      await shot('docx-case');
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          await verifySkills(instance, item, { skills: ['recenzent', 'adwokat', 'pisz-po-ludzku'] });
          break;
        } catch (err) {
          if (attempt === 2 || !/Empty stage result|Refine rate limited|fetch failed/.test(String(err.message))) throw err;
          console.log(`Retrying verifySkills after transient OpenRouter free error: ${err.message}`);
          await delay(5000);
        }
      }
      await page.goto(`${origin}/workflows`);
      await page.waitForLoadState('domcontentloaded');
      await page.waitForTimeout(1000);
      await shot('skills');
      notes.push(`DOCX ${docx.filename} V1->V2 tracked edit accepted; 3 skills verified`);
      break;
    }

    case 'ocr-azure-embed':
    case 'ocr-tesseract-embed': {
      const engine = scenario === 'ocr-azure-embed' ? 'azure' : 'tesseract';
      const item = await createCase(`Sprawa OCR ${engine}`, `CI-OCR-${engine.toUpperCase()}`);
      const res = await checkOcr({ instance, item, engine, api, page, origin, shot });
      const versionId = compose('exec', '-T', 'db', 'psql', '-XAt', '-U', 'postgres', '-c',
        `select current_version_id from public.documents where id='${res.documentId}'`);
      assert.match(versionId, /^[0-9a-f-]{36}$/, 'Missing current_version_id for OCR document');
      compose('restart', 'backend');
      await waitForBackendHealthy();
      const retrievalRaw = pipe(readFileSync('tests/e2e/scan.retrieval.cjs'), 'exec', '-T',
        '-e', 'PATRON_DB_PATH=/proc/no-server-sqlite', 'backend', 'sh', '-ec',
        '. /run/patron/env; exec node - "$@"', '_', res.documentId, versionId);
      assert.deepEqual(JSON.parse(retrievalRaw), [true, 1, 384, 1, 1, 1, 0, 1]);
      notes.push(`${engine} OCR + 384D E5 + semantic/BM25 retrieval verified after backend restart`);
      break;
    }

    case 'mcp-tools': {
      const res = await checkMcp({ instance, page, origin, shot });
      notes.push(`7/7 bundled MCP OK; repertorium=${res.repertorium}`);
      break;
    }

    default:
      throw new Error(`Unknown E2E scenario: ${scenario}`);
  }

  if (upstreamNotices.length) {
    const uniqUp = [...new Set(upstreamNotices)];
    console.log('Known upstream notices:', uniqUp.join(' | '));
    notes.push(`upstream: ${uniqUp.join(', ')}`);
  }
  if (requestLog.length) {
    const uniq = [...new Set(requestLog)];
    console.log('HTTP/network notices:', uniq.join(' | '));
    notes.push(`notices: ${uniq.slice(0, 6).join(', ')}`);
  }
  assert.equal(browserErrors.length, 0, `Browser errors detected: ${browserErrors.join(' | ')}`);
  status = 'pass';
  console.log(`PASS ${scenario}: ${notes.join('; ')}`);
} catch (error) {
  failureMessage = sanitize(error?.message || error);
  console.error(`FAIL ${scenario}: ${failureMessage}`);
  if (upstreamNotices.length) console.error('Known upstream notices:', [...new Set(upstreamNotices)].join(' | '));
  if (requestLog.length) console.error('HTTP/network notices:', [...new Set(requestLog)].join(' | '));
  if (browserErrors.length) console.error('Browser errors:', [...new Set(browserErrors)].join(' | '));
  process.exitCode = 1;
} finally {
  if (resultFile) {
    try {
      writeFileSync(resultFile, JSON.stringify({
        scenario,
        label,
        status,
        error: failureMessage || null,
        notes: notes.join('; ') || null,
        browserErrors,
        screenshots,
        durationMs: Date.now() - startTime,
      }, null, 2) + '\n');
    } catch {}
  }
  await browser?.close();
  httpsProxy.closeAllConnections();
  httpsProxy.close();
  gwForwarder.closeAllConnections();
  gwForwarder.close();
  backendForwarder.closeAllConnections();
  backendForwarder.close();
  rmSync(tlsDir, { recursive: true, force: true });
}
