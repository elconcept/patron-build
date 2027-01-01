// Unified greenfield E2E runner for compose.yaml on GitHub Actions.
// Each scenario runs independently on its own VM against the directly published host port
// and bind-mounted PATRON_DATA_DIR, saving synthetic UI screenshots.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { X509Certificate, createHash, randomBytes } from 'node:crypto';
import { createServer as createHttpsServer } from 'node:https';
import { createServer as createHttpServer, request as httpRequest } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
const dataDir = process.env.PATRON_DATA_DIR || '';
assert.ok(dataDir, 'PATRON_DATA_DIR is required');
const gatewayHost = process.env.PATRON_BIND_ADDR || '127.0.0.1';
const gatewayPort = Number(process.env.PATRON_PORT || 28471);
const envFile = process.env.E2E_ENV_FILE || '';
const screenshotDir = resolve(process.env.E2E_SCREENSHOT_DIR || 'screenshots');
const resultFile = process.env.E2E_RESULT_FILE || '';
const label = process.env.E2E_SCENARIO_LABEL || scenario;
const startTime = Date.now();

mkdirSync(screenshotDir, { recursive: true });

const composePrefix = envFile ? ['compose', '--env-file', envFile] : ['compose'];
const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8', stdio: 'pipe', maxBuffer: 32 * 1024 * 1024 }).trim();
const compose = (...args) => docker(...composePrefix, ...args);
const pipe = (input, ...args) => {
  try {
    return execFileSync('docker', [...composePrefix, ...args], {
      input, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], maxBuffer: 32 * 1024 * 1024,
    }).trim();
  } catch (err) {
    const out = String(err.stdout || '').trim().slice(0, 600);
    const eout = String(err.stderr || '').trim().slice(0, 600);
    throw new Error(`${err.message}${out ? ' | stdout=' + out : ''}${eout ? ' | stderr=' + eout : ''}`);
  }
};

const instance = { e2e: true, compose, pipe, config: {} };

let password = process.env.PATRON_ADMIN_PASSWORD || '';

function sanitize(value) {
  let text = String(value ?? '');
  if (origin) text = text.replaceAll(origin, '<ORIGIN>');
  if (host) text = text.replaceAll(host, '<HOST>');
  if (password) text = text.replaceAll(password, '<PASSWORD>');
  text = text.replace(/\/mcp\/[A-Za-z0-9._-]+/g, '/mcp/<REDACTED>');
  return text.slice(0, 2000);
}

function readGeneratedEnv() {
  const cfg = JSON.parse(compose('config', '--format', 'json'));
  const setupImage = cfg.services?.prepare?.image;
  assert.ok(setupImage, 'Cannot locate setup image in compose config');
  const raw = docker('run', '--rm', '--entrypoint', 'sh', '-v', `${join(dataDir, 'install')}:/state:ro`, setupImage, '-c', 'cat /state/.env');
  const map = {};
  for (const line of raw.split(/\r?\n/)) {
    const idx = line.indexOf('=');
    if (idx > 0) map[line.slice(0, idx)] = line.slice(idx + 1);
  }
  return map;
}

if (!password) {
  const generated = readGeneratedEnv();
  assert.ok(generated.PATRON_ADMIN_PASSWORD && generated.PATRON_ADMIN_PASSWORD.length >= 32,
    'Auto-generated PATRON_ADMIN_PASSWORD missing or too short in PATRON_DATA_DIR/install/.env');
  password = generated.PATRON_ADMIN_PASSWORD;
  console.log('Loaded auto-generated operator password from bind-mounted install/.env (length ' + password.length + ').');
}

const gateway = () => `http://${gatewayHost}:${gatewayPort}`;

// Confirm direct host-port exposure is reachable before opening Chromium.
{
  const health = await fetch(gateway() + '/backend/health', { signal: AbortSignal.timeout(15000) });
  assert.equal(health.status, 200, `Direct host port ${gateway()}/backend/health returned HTTP ${health.status}`);
}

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
  const upstream = httpRequest({ hostname: gatewayHost, port: gatewayPort, method: req.method, path: req.url, headers: req.headers }, r => {
    res.writeHead(r.statusCode, r.headers);
    r.on('error', () => res.destroy()).pipe(res);
  });
  upstream.on('error', () => res.destroy());
  req.pipe(upstream);
});

// Plain loopback forwarders for legacy modules (docx.mjs / skills.mjs) using runtime/accounts.mjs.
const forward = (prefix = '') => createHttpServer((req, res) => {
  const upstream = httpRequest({ hostname: gatewayHost, port: gatewayPort, method: req.method, path: prefix + req.url, headers: req.headers }, r => {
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
const warnings = [];
const browserErrors = [];
const requestLog = [];
const upstreamNotices = [];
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

  // Only allow the known E2E-only generate-title 500 when using openrouter/free key (upstream
  // DEFAULT_TITLE_MODEL is paid). ALL 401 errors (including status hooks) MUST now fail E2E.
  const knownUpstream = (statusCode, rawUrl) => {
    let path = '';
    try { path = new URL(rawUrl).pathname; } catch { return null; }
    if (statusCode === 500 && /^\/backend\/chat\/[0-9a-f-]{36}\/generate-title$/.test(path)) {
      return 'upstream 500 /backend/chat/:id/generate-title';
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
      browserErrors.push(msg);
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

  const verifyPerimeterBar = async () => {
    const bar = page.locator('[data-testid="perimeter-bar"]');
    await bar.waitFor({ state: 'visible', timeout: 30000 });
    await page.waitForFunction(() => {
      const el = document.querySelector('[data-testid="perimeter-bar"]');
      if (!el) return false;
      const text = (el.textContent || '').toLowerCase();
      return el.getAttribute('data-posture') !== 'unknown'
        && !text.includes('nie potwierdzam')
        && text.includes('bramka mcp')
        && text.includes('aktywna');
    }, null, { timeout: 30000 });
    const posture = await bar.getAttribute('data-posture');
    const barText = (await bar.textContent()) || '';
    assert.ok(posture === 'cloud' || posture === 'local' || posture === 'cloud-blocked',
      `Unexpected perimeter posture: ${posture}`);
    assert.ok(!/nie potwierdzam/i.test(barText), `Perimeter bar still shows unknown status: ${barText}`);
    assert.match(barText, /bramka mcp/i, `Perimeter bar missing Bramka MCP: ${barText}`);
    assert.match(barText, /aktywna/i, `Perimeter bar missing aktywna: ${barText}`);
    // HIDE-MCP-WARNING-BANNER: top red MCP warning banner must remain hidden while PerimeterBar stays active.
    assert.equal(await page.locator('[data-testid="mcp-security-banner"]').count(), 0,
      'Top MCP warning banner should be hidden by HIDE-MCP-WARNING-BANNER');
    console.log(`Perimeter bar verified: posture=${posture} (top MCP warning banner hidden)`);
  };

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
  assert.match(apikey, /^sb_publishable_/, 'Expected per-installation generated sb_publishable_ key');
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
      await verifyPerimeterBar();
      await shot('assistant');

      // Verify unified bind-mount directory layout and auto-generated models.toml.
      for (const rel of ['models.toml', 'install', 'minio', 'patron', 'supabase/db-data', 'runtime/backend']) {
        assert.ok(existsSync(join(dataDir, rel)), `Expected bind-mounted path ${rel} under PATRON_DATA_DIR`);
      }
      const tomlPath = join(dataDir, 'models.toml');
      const initialToml = readFileSync(tomlPath, 'utf8');
      assert.ok(initialToml.includes('"openrouter/google/gemini-3-flash-preview"'), 'Initial models.toml missing default upstream model');
      assert.ok(initialToml.includes('"gpt-5.4-mini"'), 'Initial models.toml missing gpt-5.4-mini');
      assert.ok(initialToml.includes('"ollama/SpeakLeash/bielik-11b-v2.3-instruct:Q4_K_M"'), 'Initial models.toml missing Bielik');

      const initialProfile = await (await api('/user/profile')).json();
      const initialCatalog = (initialProfile.modelCatalog || '').split(',').filter(Boolean);
      assert.equal(initialCatalog.length, 12, `Expected 12 upstream models from models.toml, got ${initialCatalog.length}`);
      assert.equal(initialProfile.defaultChatModel, 'openrouter/google/gemini-3-flash-preview');

      const item = await createCase('Sprawa startowa', 'CI-BOOT');
      const pdf = await makePdf('<h1>Patron Boot</h1><p>Syntetyczny dokument testowy.</p>');
      const form = new FormData();
      form.set('file', new Blob([pdf], { type: 'application/pdf' }), 'boot.pdf');
      const doc = await (await api(`/projects/${item.id}/documents`, 201, form)).json();
      await waitForIndex(doc.id);

      // Edit models.toml (comment out gpt-5.4-mini, add openrouter/openrouter/free, change default_chat_model),
      // then tear down and recreate the entire stack to verify prepare NEVER overwrites user edits.
      const editedToml = initialToml
        .replace('default_chat_model = "openrouter/google/gemini-3-flash-preview"', 'default_chat_model = "openrouter/openrouter/free"')
        .replace('"gpt-5.4-mini",', '# "gpt-5.4-mini",')
        .replace('\n]\n', '\n  # E2E-USER-EDIT-SURVIVED\n  "openrouter/openrouter/free",\n]\n');
      assert.ok(editedToml.includes('# E2E-USER-EDIT-SURVIVED'), 'Failed to prepare edited models.toml');
      writeFileSync(tomlPath, editedToml);

      compose('down', '--timeout', '15');
      process.env.PATRON_ADMIN_PASSWORD = randomBytes(24).toString('hex');
      compose('up', '--pull', 'never', '--no-build', '-d', '--wait', '--wait-timeout', '420');

      const afterToml = readFileSync(tomlPath, 'utf8');
      assert.ok(afterToml.includes('# E2E-USER-EDIT-SURVIVED'), 'models.toml was overwritten on container recreate!');
      const afterProfile = await (await api('/user/profile')).json();
      const afterCatalog = (afterProfile.modelCatalog || '').split(',').filter(Boolean);
      assert.equal(afterProfile.defaultChatModel, 'openrouter/openrouter/free', 'Edited default_chat_model not active after recreate');
      assert.ok(afterCatalog.includes('openrouter/openrouter/free'), 'Added model missing from /user/profile after recreate');
      assert.ok(!afterCatalog.includes('gpt-5.4-mini'), 'Commented-out gpt-5.4-mini still present in /user/profile after recreate');
      console.log(`models.toml verified across container recreate (${afterCatalog.length} active models, default=${afterProfile.defaultChatModel}).`);

      const preview = await api(`/single-documents/${doc.id}/display`);
      assert.ok(Buffer.from(await preview.arrayBuffer()).equals(pdf), 'PDF mismatch after restart');
      await page.reload();
      await page.getByText('CI-BOOT', { exact: false }).first().waitFor({ state: 'visible', timeout: 30000 });
      await verifyPerimeterBar();
      await shot('after-restart');
      const signIn = await fetch(gateway() + '/auth/v1/token?grant_type=password', {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000),
        headers: { apikey, 'content-type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      assert.equal(signIn.status, 200, 'Original generated password stopped working after restart');
      assert.equal((await signIn.json()).user.id, user.id);

      // Verify /signup is enabled with auto-confirm by default (DISABLE_SIGNUP=false, ENABLE_EMAIL_AUTOCONFIRM=true).
      const newEmail = `newuser-${randomBytes(4).toString('hex')}@patron.local`;
      const newPass = randomBytes(16).toString('hex');
      const signedUp = await fetch(gateway() + '/auth/v1/signup', {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000),
        headers: { apikey, 'content-type': 'application/json' },
        body: JSON.stringify({ email: newEmail, password: newPass }),
      });
      assert.equal(signedUp.status, 200, `Expected /auth/v1/signup HTTP 200, got ${signedUp.status}`);
      const signedUpJson = await signedUp.json();
      assert.ok(signedUpJson?.access_token && signedUpJson?.user?.email === newEmail,
        'Expected immediate access_token on signup (ENABLE_EMAIL_AUTOCONFIRM=true)');
      console.log('Verified /auth/v1/signup creates confirmed user immediately without SMTP.');

      notes.push('Bind mounts + direct port 28471 + auto password + models.toml edit survived recreate + /signup autoconfirm + zero 401s');
      break;
    }

    case 'case-files': {
      await verifyPerimeterBar();
      const item = await createCase('Sprawa akt', 'CI-FILES');
      // UI-I18N-PL: verify Polish buttons and absence of replaced English literals.
      await page.getByRole('button', { name: 'Dodaj podfolder', exact: true }).waitFor({ state: 'visible', timeout: 15000 });
      await page.getByRole('button', { name: 'Dodaj dokumenty', exact: true }).waitFor({ state: 'visible', timeout: 15000 });
      await page.getByRole('button', { name: 'Przegląd tabelaryczny', exact: true }).waitFor({ state: 'visible', timeout: 15000 });
      assert.equal(await page.getByRole('button', { name: 'Add Subfolder', exact: true }).count(), 0, 'English Add Subfolder still visible');
      assert.equal(await page.getByRole('button', { name: 'Add Documents', exact: true }).count(), 0, 'English Add Documents still visible');
      assert.equal(await page.getByRole('button', { name: 'Tabular Review', exact: true }).count(), 0, 'English Tabular Review still visible');
      // CLOUD-CONSENT-UI: with PATRON_ALLOW_PRIVILEGED_CLOUD=true, checkbox must appear checked & disabled.
      const cloudBox = page.locator('[data-testid="project-cloud-consent"]');
      await cloudBox.waitFor({ state: 'visible', timeout: 15000 });
      await page.waitForFunction(() => {
        const el = document.querySelector('[data-testid="project-cloud-consent"]');
        return Boolean(el && el.checked && el.disabled);
      }, null, { timeout: 15000 });
      assert.equal(await cloudBox.isChecked(), true, 'Cloud consent checkbox must be checked when global privileged cloud is allowed');
      assert.equal(await cloudBox.isDisabled(), true, 'Cloud consent checkbox must be disabled when global privileged cloud is allowed');
      console.log('Verified UI-I18N-PL buttons and CLOUD-CONSENT-UI checked+disabled checkbox.');
      const pdf = await makePdf('<h1>Patron Akta</h1><p>Karta akt do uploadu, podgladu i usuniecia.</p>');
      const doc = await uploadPdf({ page, origin, item, pdf, shot });
      await removePdf({ page, origin, item, document: doc, shot, api });
      await api(`/projects/${item.id}`, 204, undefined, 'DELETE');
      const list = await (await api('/projects')).json();
      assert.ok(!list.some(p => p.id === item.id), 'Deleted case still present in GET /projects');
      notes.push('Create case, UI-I18N-PL + HIDE-MCP-WARNING-BANNER + CLOUD-CONSENT-UI, upload/preview/delete PDF, delete case OK');
      break;
    }

    case 'pdf-download': {
      await verifyPerimeterBar();
      const item = await createCase('Sprawa pobierania', 'CI-DL');
      const pdf = await makePdf('<h1>Patron Download</h1><p>Test pobierania PDF przez przegladarke.</p>');
      const doc = await uploadPdf({ page, origin, item, pdf, shot: async () => {} });

      // Verify MINIO-DOWNLOAD-PROXY rewrote ONLY the exact signed prefix and enforces strict 403 negatives.
      const meta = await (await api(`/single-documents/${doc.id}/url`)).json();
      assert.ok(typeof meta.url === 'string' && meta.url.startsWith(`${origin}/s3/patron/`),
        `Expected signed URL starting with <ORIGIN>/s3/patron/, got host ${(() => { try { return new URL(meta.url).host; } catch { return 'invalid'; } })()}`);
      const signed = new URL(meta.url);
      const sig = signed.searchParams.get('X-Amz-Signature');
      assert.match(sig ?? '', /^[0-9a-f]{64}$/, 'Missing 64-hex SigV4 signature');
      const tampered = new URL(signed.href);
      tampered.searchParams.set('X-Amz-Signature', (sig[0] === 'a' ? 'b' : 'a') + sig.slice(1));

      const probe = (path, method = 'GET', body) => fetch(gateway() + path, {
        method, redirect: 'error', body, signal: AbortSignal.timeout(15000),
      });
      // 1. Unsigned GET must return 403.
      assert.equal((await probe(signed.pathname)).status, 403, 'Unsigned /s3/patron object must return 403');
      // 2. Tampered signature must return 403 from MinIO.
      assert.equal((await probe(tampered.pathname + tampered.search)).status, 403, 'Tampered signature must return 403');
      // 3. Bucket listing and root paths must return 403.
      for (const blockedPath of ['/s3', '/s3/', '/s3/patron', '/s3/patron/', '/s3/patron?list-type=2', '/s3/patron/?list-type=2', `/s3/other/file.pdf${signed.search}`]) {
        assert.equal((await probe(blockedPath)).status, 403, `Expected 403 for ${blockedPath}`);
      }
      // 4. Write/delete methods with valid signature must return 403.
      assert.equal((await probe(signed.pathname + signed.search, 'PUT', 'blocked')).status, 403, 'PUT to /s3/patron must return 403');
      assert.equal((await probe(signed.pathname + signed.search, 'DELETE')).status, 403, 'DELETE to /s3/patron must return 403');
      console.log('Verified all MINIO-DOWNLOAD-PROXY negative 403 guards (unsigned, tampered sig, listing, foreign bucket, PUT, DELETE).');

      // 5. Real Chromium click on Pobierz downloads exact PDF bytes.
      const { size } = await checkDownload({ page, origin, item, document: doc, pdf, shot });
      notes.push(`Negative 403 guards passed; Chromium downloaded ${size} bytes matching PDF`);
      break;
    }

    case 'chat-main': {
      await verifyPerimeterBar();
      const res = await runChat({ page, origin, item: null, document: null, shot, api, compose });
      notes.push(`Main assistant (${process.env.E2E_LLM_MODEL || 'gemini-3.1-flash-lite-preview'}) chat ${res.chatId.slice(0, 8)} returned 425`);
      break;
    }

    case 'chat-case': {
      await verifyPerimeterBar();
      const item = await createCase('Sprawa rozmowy', 'CI-CHAT');
      const pdf = await makePdf('<h1>Dokument testowy</h1><p>PATRON 76983. Miesięczna wpłata czynszu wynosi 4287 zł.</p>');
      const doc = await uploadPdf({ page, origin, item, pdf, shot: async () => {} });
      await waitForIndex(doc.id);
      const res = await runChat({ page, origin, item, document: doc, shot, api, compose });
      notes.push(`Case (${process.env.E2E_LLM_MODEL || 'gemini-3.1-flash-lite-preview'}) chat ${res.chatId.slice(0, 8)} read uploaded PDF (76983, 4287)`);
      break;
    }

    case 'docx-skills': {
      await verifyPerimeterBar();
      const item = await createCase('Sprawa DOCX', 'CI-DOCX');
      const docx = await verifyDocx(instance, item);
      await page.goto(`${origin}/projects/${item.id}`);
      await page.getByText(docx.filename, { exact: false }).first().waitFor({ state: 'visible', timeout: 30000 });
      await shot('docx-case');
      for (let attempt = 1; attempt <= 4; attempt++) {
        try {
          await verifySkills(instance, item, { skills: ['recenzent', 'adwokat', 'pisz-po-ludzku'] });
          break;
        } catch (err) {
          if (attempt === 4 || !/Empty stage result|Refine rate limited|429|RESOURCE_EXHAUSTED|503|UNAVAILABLE|overloaded|fetch failed|timed out|socket hang up/.test(String(err.message))) throw err;
          console.log(`Retrying verifySkills (attempt ${attempt + 1}/4) after transient LLM error: ${err.message}`);
          await delay(20000);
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
      await page.waitForLoadState('networkidle').catch(() => {});
      compose('restart', 'backend');
      await waitForBackendHealthy();
      const retrievalRaw = pipe(readFileSync('tests/e2e/scan.retrieval.cjs'), 'exec', '-T',
        '-e', 'PATRON_DB_PATH=/proc/no-server-sqlite', 'backend', 'sh', '-ec',
        '. /run/patron/env; exec node - "$@"', '_', res.documentId, versionId);
      assert.deepEqual(JSON.parse(retrievalRaw), [true, 1, 384, 1, 1, 1, 0, 1]);
      if (engine === 'tesseract') {
        // Also confirm real fallback from unreachable Azure endpoint -> local Tesseract in the container.
        const fbRaw = pipe(readFileSync('tests/e2e/scan.cjs'), 'exec', '-T', 'backend', 'node', '-', 'fallback');
        const fb = JSON.parse(fbRaw);
        assert.equal(fb.engine, 'tesseract', 'Expected fallback to local tesseract when Azure is unreachable');
        assert.equal(fb.textHash, res.digest, 'Fallback Tesseract digest must match local OCR');
        notes.push('Tesseract without credentials + unreachable-Azure fallback -> Tesseract + 384D E5 + retrieval after restart');
      } else {
        notes.push('Azure Document Intelligence (no fallback) + 384D E5 + semantic/BM25 retrieval after restart');
      }
      break;
    }

    case 'mcp-tools': {
      await verifyPerimeterBar();
      const res = await checkMcp({ instance, page, origin, shot });
      const passedCount = Object.values(res.bundled).filter(Boolean).length;
      if (res.warnings?.length) {
        warnings.push(...res.warnings);
        notes.push(`${passedCount}/7 bundled MCP OK + Repertorium=${res.repertorium}; WARN (external outage): ${res.warnings.length}`);
      } else {
        notes.push(`7/7 bundled MCP OK + Repertorium=${res.repertorium}`);
      }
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
  assert.equal(browserErrors.length, 0, `Browser errors detected: ${[...new Set(browserErrors)].join(' | ')}`);
  status = 'pass';
  console.log(`PASS ${scenario}: ${notes.join('; ')}`);
} catch (error) {
  failureMessage = sanitize(error?.message || error);
  console.error(`FAIL ${scenario}: ${failureMessage}`);
  if (upstreamNotices.length) console.error('Known upstream notices:', [...new Set(upstreamNotices)].join(' | '));
  if (requestLog.length) console.error('HTTP/network notices:', [...new Set(requestLog)].slice(0, 12).join(' | '));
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
        warnings,
        browserErrors: [...new Set(browserErrors)],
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
