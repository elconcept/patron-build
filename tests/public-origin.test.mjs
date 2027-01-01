import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
const script = resolve('changes/public-origin.cjs');

function next(t, withKey = true) {
  const dir = mkdtempSync(join(tmpdir(), 'patron-site-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, '.next/static/chunks'), { recursive: true });
  const route = join(dir, '.next/routes-manifest.json');
  const bundle = join(dir, '.next/static/chunks/browser.js');
  writeFileSync(route, JSON.stringify({ csp: "connect-src 'self' https://patron-origin.invalid" }));
  writeFileSync(bundle, JSON.stringify([
    'https://patron-origin.invalid/backend',
    'https://patron-origin.invalid',
    withKey ? 'sb_publishable_patron_origin_placeholder' : 'no-key',
    'https://leave.invalid',
  ]));
  return {
    route,
    bundle,
    run: (url, key) => spawnSync(process.execPath, [script], {
      cwd: dir,
      encoding: 'utf8',
      env: {
        ...(url !== undefined ? { PATRON_PUBLIC_URL: url } : {}),
        ...(key !== undefined ? { NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY: key } : {}),
      },
    }),
  };
}

const VALID_KEY = 'sb_publishable_0123456789abcdef0123456789abcdef';
const VALID_JWT = [
  Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url'),
  Buffer.from(JSON.stringify({ iss: 'supabase', role: 'anon' })).toString('base64url'),
  'a'.repeat(43),
].join('.');

test('Compose provides the URL and publishable/anon key for browser bundles and CSP, including on restart', t => {
  for (const [url, key] of [
    ['https://first.example.org', VALID_KEY],
    ['http://192.168.10.20:8080', VALID_JWT],
  ]) {
    const { route, bundle, run } = next(t, true);
    for (let i = 0; i < 2; i++) assert.equal(run(url, key).status, 0);
    assert.deepEqual(JSON.parse(readFileSync(bundle, 'utf8')), [url + '/backend', url, key, 'https://leave.invalid']);
    assert.equal(JSON.parse(readFileSync(route, 'utf8')).csp, "connect-src 'self' " + url);
  }
});

test('a missing or unsafe origin or key never produces a browser configuration', t => {
  const { route, bundle, run } = next(t, true);
  for (const url of [undefined, '', 'file:///tmp', 'https://user:pass@bad.example', 'https://example.org/more', 'https://example.org?x', 'https://example.org#key', 'https://patron-origin.invalid']) {
    assert.notEqual(run(url, VALID_KEY).status, 0);
    assert.ok(readFileSync(bundle, 'utf8').includes('patron-origin.invalid'));
    assert.ok(readFileSync(route, 'utf8').includes('patron-origin.invalid'));
  }
  for (const key of [undefined, '', 'short', 'sb_publishable_patron_origin_placeholder', 'not-a-key', 'eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.sig']) {
    assert.notEqual(run('https://ok.example.org', key).status, 0);
    assert.ok(readFileSync(bundle, 'utf8').includes('sb_publishable_patron_origin_placeholder'));
  }
});
