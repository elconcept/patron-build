import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const { recognize } = createRequire(import.meta.url)('../changes/ocr.cjs');
const EP = 'https://example.cognitiveservices.azure.com';
const KEY = '0123456789abcdef0123456789abcdef';
const ENV = { AZURE_DOCUMENT_ENDPOINT: EP, AZURE_DOCUMENT_KEY: KEY };
const BASE = `${EP}/documentintelligence/documentModels/prebuilt-read`;
const ANALYZE = `${BASE}:analyze?api-version=2024-11-30`;
const OP = `${BASE}/analyzeResults/op-123?api-version=2024-11-30`;
const dir = mkdtempSync(join(tmpdir(), 'ocr-test-'));
const file = join(dir, 'sample.png');
writeFileSync(file, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64'));
after(() => rmSync(dir, { recursive: true, force: true }));
const json = (status, body, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
const contains = (call, needle) => String(call.url).includes(needle) || String(call.init.body ?? '').includes(needle) || [...new Headers(call.init.headers ?? {}).values()].some((v) => v.includes(needle));
const delays = [];
const delay = async (ms) => { delays.push(ms); };
const accepted = (status, location) => new Response(null, { status, headers: location ? { 'operation-location': location } : {} });

test('Azure OCR polls running then succeeded and returns analyzeResult.content', async () => {
  const calls = []; let polls = 0;
  const request = { fetch: async (url, init = {}) => {
    calls.push({ url: String(url), init });
    if (String(url) === ANALYZE) { assert.equal(init.method, 'POST'); return accepted(202, OP); }
    assert.equal(String(url), OP);
    assert.equal((init.method ?? 'GET').toUpperCase(), 'GET');
    polls += 1;
    return json(200, polls === 1 ? { status: 'running' } : { status: 'succeeded', analyzeResult: { content: 'Syntetyczny tekst OCR' } });
  } };
  const out = await recognize(file, { env: ENV, request, delay, local: async () => assert.fail('local OCR must not be used') });
  assert.deepEqual(out, { text: 'Syntetyczny tekst OCR', engine: 'azure' });
  assert.equal(calls.length, 3); assert.equal(polls, 2);
  assert.ok(calls.every((call) => contains(call, KEY)));
  assert.ok(delays.some((ms) => typeof ms === 'number' && ms >= 0));
});

test('missing Azure key uses local OCR without any request', async () => {
  let fetched = false;
  const request = { fetch: async () => { fetched = true; throw new Error('network forbidden'); } };
  for (const env of [{}, { AZURE_DOCUMENT_ENDPOINT: EP }]) {
    const out = await recognize(file, { env, request, delay, local: async () => 'Tekst lokalny' });
    assert.deepEqual(out, { text: 'Tekst lokalny', engine: 'tesseract' });
  }
  assert.equal(fetched, false);
});

test('Azure network error or unreachable host falls back to local Tesseract OCR', async () => {
  for (const err of [new TypeError('fetch failed'), Object.assign(new Error('getaddrinfo ENOTFOUND'), { code: 'ENOTFOUND' })]) {
    let calls = 0, localCalls = 0;
    const request = { fetch: async () => { calls += 1; throw err; } };
    const out = await recognize(file, { env: ENV, request, delay, local: async () => { localCalls += 1; return 'Tekst po fallbacku sieciowym'; } });
    assert.deepEqual(out, { text: 'Tekst po fallbacku sieciowym', engine: 'tesseract' });
    assert.equal(calls, 1);
    assert.equal(localCalls, 1);
  }
});

test('Azure 429, failed and empty result fall back to local OCR', async () => {
  for (const mode of ['429', 'failed', 'empty']) {
    let calls = 0, localCalls = 0;
    const request = { fetch: async (url) => {
      calls += 1;
      if (mode === '429') return new Response(null, { status: 429 });
      if (calls === 1) { assert.equal(String(url), ANALYZE); return accepted(202, OP); }
      assert.equal(String(url), OP);
      return json(200, mode === 'failed' ? { status: 'failed', error: { code: 'synthetic', message: 'Synthetic detail' } } : { status: 'succeeded', analyzeResult: { content: '   ' } });
    } };
    const out = await recognize(file, { env: ENV, request, delay, local: async () => { localCalls += 1; return 'Tekst zapasowy'; } });
    assert.deepEqual(out, { text: 'Tekst zapasowy', engine: 'tesseract' });
    assert.equal(calls, mode === '429' ? 1 : 2); assert.equal(localCalls, 1);
  }
});

test('untrusted Azure endpoint host is refused before any request', async () => {
  for (const endpoint of ['https://example.evil.invalid', 'https://example.cognitiveservices.azure.com.evil.invalid', 'https://evil.example-cognitiveservices.azure.com']) {
    const calls = [];
    const request = { fetch: async (url, init = {}) => { calls.push({ url: String(url), init }); return new Response(null, { status: 500 }); } };
    const out = await recognize(file, { env: { AZURE_DOCUMENT_ENDPOINT: endpoint, AZURE_DOCUMENT_KEY: KEY }, request, delay, local: async () => 'Tekst lokalny' });
    assert.deepEqual(out, { text: 'Tekst lokalny', engine: 'tesseract' }); assert.deepEqual(calls, []);
  }
});

test('foreign operation-location is not fetched and the key is never leaked', async () => {
  const foreign = `${EP.replace('example.', 'evil.')}/documentintelligence/documentModels/prebuilt-read/analyzeResults/op-9?api-version=2024-11-30`;
  const calls = [];
  const request = { fetch: async (url, init = {}) => {
    calls.push({ url: String(url), init });
    if (String(url) === ANALYZE) return accepted(202, foreign);
    return json(200, { status: 'succeeded', analyzeResult: { content: 'Obcy tekst' } });
  } };
  const out = await recognize(file, { env: ENV, request, delay, local: async () => 'Tekst lokalny' });
  assert.deepEqual(out, { text: 'Tekst lokalny', engine: 'tesseract' });
  assert.equal(calls.length, 1); assert.ok(calls.every((call) => new URL(call.url).origin === new URL(EP).origin));
});

test('redirects are not followed to a foreign origin with the Azure key', async () => {
  const evil = 'https://evil.invalid/steal', calls = [];
  const request = { fetch: async (url, init = {}) => {
    calls.push({ url: String(url), init });
    if (new URL(url).origin !== 'https://evil.invalid') {
      const mode = init.redirect ?? 'follow';
      if (mode === 'error') throw new TypeError('redirect blocked');
      if (mode === 'follow') return request.fetch(evil, init);
      return new Response(null, { status: 302, headers: { location: evil } });
    }
    return json(200, { status: 'succeeded', analyzeResult: { content: 'Obcy tekst' } });
  } };
  const out = await recognize(file, { env: ENV, request, delay, local: async () => 'Tekst lokalny' });
  assert.deepEqual(out, { text: 'Tekst lokalny', engine: 'tesseract' });
  assert.ok(calls.every((call) => new URL(call.url).origin === new URL(EP).origin));
});

test('empty result from both engines rejects without secrets or upstream details', async () => {
  const loc = `${BASE}/analyzeResults/op-detail-777?api-version=2024-11-30`; let localCalls = 0;
  const request = { fetch: async (url) => {
    if (String(url) === ANALYZE) return accepted(202, loc);
    assert.equal(String(url), loc);
    return json(200, { status: 'succeeded', analyzeResult: { content: '' } });
  } };
  await assert.rejects(recognize(file, { env: ENV, request, delay, local: async () => { localCalls += 1; return ' \n '; } }), (error) => {
    assert.ok(error instanceof Error);
    for (const detail of [KEY, 'example.cognitiveservices.azure.com', 'op-detail-777']) assert.ok(!String(error.message).includes(detail));
    return true;
  });
  assert.equal(localCalls, 1);
});

test('unsafe origins or paths cannot receive credentials and polling is bounded', async () => {
  for (const endpoint of [EP.replace('https:', 'http:'), EP + '/untrusted', EP + '?q=1',
    EP + ':8080', EP.replace('example.', 'other@example.'), EP + '#fragment']) {
    let calls = 0;
    await recognize(file, {env:{ ...ENV, AZURE_DOCUMENT_ENDPOINT:endpoint }, delay,
      request:{fetch:async () => { calls++; }}, local:async () => 'local'});
    assert.equal(calls, 0);
  }
  for (const location of [EP + '/arbitrary', OP.replace('2024-11-30', 'other'), OP, '']) {
    let calls = 0;
    const out = await recognize(file, {env:{ ...ENV, AZURE_DOCUMENT_ENDPOINT: EP + '//' }, delay,
      request:{fetch:async () => ++calls === 1 ? accepted(202, location) : json(200, {status:'running'})},
      local:async () => 'local'});
    assert.equal(out.engine, 'tesseract');
    if (location === OP) assert.ok(calls > 1 && calls <= 45);
    else assert.equal(calls, 1);
  }
});

test('both engine errors become a single sanitized error', async () => {
  const fail = async () => { throw new Error(KEY); };
  await assert.rejects(recognize(file, {env:ENV, request:{fetch:fail}, delay, local:fail}),
    error => !String(error).includes(KEY) && /OCR/.test(error.message));
});

test('a PDF or plain text cannot be submitted for cloud OCR', async () => {
  for (const body of ['%PDF-1.6\n', 'ordinary text\n']) {
    const input = join(dir, 'not-image.png');
    writeFileSync(input, body);
    let calls = 0;
    await assert.rejects(recognize(input, {
      env:ENV, request:{fetch:async () => { calls++; }}, local:async () => '', delay,
    }), /OCR/);
    assert.equal(calls, 0);
  }
});
