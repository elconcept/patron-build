'use strict';
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { convert } = require('./relay.cjs');

const endpoint = 'http://ocr.test/v1/ocr';
const fileToken = 'fixture-file-token-00000000000000';
const envToken = 'fixture-env-token-000000000000000';

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'patron-ocr-relay-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const input = path.join(root, 'input.pdf');
  const tokenFile = path.join(root, 'private-token-name');
  fs.writeFileSync(input, 'fixture input');
  return { input, tokenFile };
}

test('a configured token file supplies the existing bearer authentication', async t => {
  const { input, tokenFile } = fixture(t);
  fs.writeFileSync(tokenFile, fileToken + '\n');
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(String(url), endpoint);
    assert.equal(options.headers.Authorization, `Bearer ${fileToken}`);
    assert.equal(options.body.toString(), 'fixture input');
    return Response.json({ engine: 'azure-adi-layout', cloud: true, markdown: '[Page 1]\nFixture' });
  });

  const result = await convert(input, {
    PATRON_OCR_SERVICE_URL: endpoint,
    PATRON_OCR_SERVICE_TOKEN_FILE: tokenFile,
    PATRON_OCR_SERVICE_TOKEN: envToken,
  });
  assert.equal(result.markdown, '[Page 1]\nFixture');
});

test('an unavailable or blank configured token file fails without sending a request', async t => {
  const { input, tokenFile } = fixture(t);
  const fetch = t.mock.method(globalThis, 'fetch', async () => {});
  const env = {
    PATRON_OCR_SERVICE_URL: endpoint,
    PATRON_OCR_SERVICE_TOKEN_FILE: tokenFile,
    PATRON_OCR_SERVICE_TOKEN: envToken,
  };

  await assert.rejects(convert(input, env), error => {
    assert.match(error.message, /OCR service token file/);
    assert.ok(!error.message.includes(tokenFile));
    return true;
  });
  fs.writeFileSync(tokenFile, ' \n ');
  await assert.rejects(convert(input, env), /OCR service token is missing/);
  assert.equal(fetch.mock.callCount(), 0);
});

test('installed relays can still authenticate with the existing environment token', async t => {
  const { input } = fixture(t);
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    assert.equal(options.headers.Authorization, `Bearer ${envToken}`);
    return Response.json({ engine: 'azure-adi-layout', cloud: true, markdown: '[Page 1]\nFixture' });
  });

  const result = await convert(input, {
    PATRON_OCR_SERVICE_URL: endpoint,
    PATRON_OCR_SERVICE_TOKEN: envToken,
  });
  assert.equal(result.markdown, '[Page 1]\nFixture');
});

test('unsafe tokens fail at the CLI without exposing their value or reaching fetch', t => {
  const { input, tokenFile } = fixture(t);
  const fetchGuard = path.join(path.dirname(input), 'fetch-guard.cjs');
  fs.writeFileSync(fetchGuard, `globalThis.fetch = async (_url, options) => {
    process.stdout.write('fetch reached');
    new Headers(options.headers);
    throw new Error('unexpected OCR request');
  };`);
  const marker = 'fixture-sensitive-marker-000000000000';

  for (const token of [`${marker}\nsecond-line`, `${marker}\x7f`, `${marker}é`, 'x']) {
    fs.writeFileSync(tokenFile, `${token}\n`);
    for (const source of [
      { PATRON_OCR_SERVICE_TOKEN: token },
      { PATRON_OCR_SERVICE_TOKEN_FILE: tokenFile },
    ]) {
      const result = spawnSync(process.execPath, [
        '--require', fetchGuard, require.resolve('./relay.cjs'), input,
      ], { encoding: 'utf8', timeout: 2000, env: { PATRON_OCR_SERVICE_URL: endpoint, ...source } });
      assert.equal(result.status, 1);
      assert.equal(result.stdout, '');
      assert.match(result.stderr, /^OCR failed: Private OCR service token must contain at least 32 visible ASCII characters\.\n$/);
      assert.ok(!result.stderr.includes(marker));
    }
  }
});
