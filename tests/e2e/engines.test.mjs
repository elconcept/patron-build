import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { checkOcr, checkMcp } from './check-engines.mjs';
import reads from './reads.cjs';

const dummyPdf = Buffer.from('%PDF-1.4 synthetic test pdf content %%EOF\n');
const dummyPdfB64 = dummyPdf.toString('base64');
const azureHash = createHash('sha256').update('PATRON 76983 4287 azure text').digest('hex');
const localHash = createHash('sha256').update('PATRON 76983 4287 local text').digest('hex');


test('reads.cjs exports bundled servers array and operations', () => {
  assert.deepEqual(
    [...reads.bundled].sort(),
    ['eu-compliance', 'eu-sparql', 'eureka', 'isap', 'krs', 'nsa', 'saos'],
  );
  assert.equal(Object.keys(reads.operations).length, 8);
});

test('checkOcr successfully verifies Azure OCR, upload, 384D embedding and page screenshot', async () => {
  const pipeCalls = [];
  const composeCalls = [];
  const apiCalls = [];
  const pageCalls = [];
  const shotCalls = [];

  const instance = {
    pipe(script, ...args) {
      pipeCalls.push({ script, args });
      return JSON.stringify({
        pdf: dummyPdfB64,
        engine: 'azure',
        textHash: azureHash,
        azure: azureHash,
        local: localHash,
      });
    },
    compose(...args) {
      composeCalls.push(args);
      return `1|1|384|1|${azureHash}|1\n`;
    },
  };

  const item = { id: '11111111-2222-3333-4444-555555555555', name: 'Test Case', number: 'TC-1' };
  const api = async (path, code, form) => {
    apiCalls.push({ path, code, form });
    return {
      status: code,
      json: async () => ({ id: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee', project_id: item.id }),
    };
  };
  const page = {
    async goto(url) {
      pageCalls.push(url);
    },
  };
  const shot = async (slug) => {
    shotCalls.push(slug);
  };

  const result = await checkOcr({
    instance,
    item,
    engine: 'azure',
    api,
    page,
    origin: 'http://127.0.0.1:3100',
    shot,
    timeoutMs: 1000,
    pollIntervalMs: 50,
  });

  assert.equal(pipeCalls.length, 1);
  assert.deepEqual(pipeCalls[0].args, ['exec', '-T', 'backend', 'node', '-', 'azure']);
  assert.equal(apiCalls.length, 1);
  assert.equal(apiCalls[0].path, '/projects/' + item.id + '/documents');
  assert.equal(composeCalls.length, 1);
  assert.deepEqual(pageCalls, ['http://127.0.0.1:3100/projects/' + item.id]);
  assert.deepEqual(shotCalls, ['ocr-azure']);
  assert.equal(result.engine, 'azure');
  assert.equal(result.dimension, 384);
  assert.equal(result.digest, azureHash);
});

test('checkOcr successfully verifies Tesseract OCR without Azure key', async () => {
  const pipeCalls = [];
  const composeCalls = [];
  const pageCalls = [];
  const shotCalls = [];

  const instance = {
    pipe(script, ...args) {
      pipeCalls.push({ script, args });
      return JSON.stringify({
        pdf: dummyPdfB64,
        engine: 'tesseract',
        textHash: localHash,
        local: localHash,
      });
    },
    compose(...args) {
      composeCalls.push(args);
      return `1|1|384|1|${localHash}|1\n`;
    },
  };

  const item = { id: '22222222-3333-4444-5555-666666666666', name: 'Tesseract Case', number: 'TC-2' };
  const api = async (path, code, form) => ({
    status: code,
    json: async () => ({ id: 'bbbbbbbb-cccc-dddd-eeee-ffffffffffff', project_id: item.id }),
  });
  const page = {
    async goto(url) {
      pageCalls.push(url);
    },
  };
  const shot = async (slug) => {
    shotCalls.push(slug);
  };

  const result = await checkOcr({
    instance,
    item,
    engine: 'tesseract',
    api,
    page,
    origin: 'http://127.0.0.1:3100',
    shot,
    timeoutMs: 1000,
    pollIntervalMs: 50,
  });

  assert.deepEqual(pipeCalls[0].args, ['exec', '-T', 'backend', 'node', '-', 'tesseract']);
  assert.deepEqual(pageCalls, ['http://127.0.0.1:3100/projects/' + item.id]);
  assert.deepEqual(shotCalls, ['ocr-tesseract']);
  assert.equal(result.engine, 'tesseract');
  assert.equal(result.dimension, 384);
  assert.equal(result.digest, localHash);
});

test('checkOcr rejects invalid OCR engine name', async () => {
  await assert.rejects(
    () => checkOcr({
      instance: { pipe: () => {}, compose: () => {} },
      item: { id: 'test' },
      engine: 'aws',
      api: async () => {},
      page: { goto: async () => {} },
      origin: 'http://127.0.0.1:3100',
      shot: async () => {},
    }),
    /Invalid OCR engine 'aws'/,
  );
});

test('checkOcr rejects Azure OCR when fallback matches local hash', async () => {
  const instance = {
    pipe() {
      return JSON.stringify({
        pdf: dummyPdfB64,
        engine: 'azure',
        textHash: localHash,
        azure: localHash,
        local: localHash,
      });
    },
    compose() {
      return `1|1|384|1|${localHash}|1\n`;
    },
  };

  await assert.rejects(
    () => checkOcr({
      instance,
      item: { id: '33333333-4444-5555-6666-777777777777' },
      engine: 'azure',
      api: async () => ({
        json: async () => ({ id: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee', project_id: '33333333-4444-5555-6666-777777777777' }),
      }),
      page: { goto: async () => {} },
      origin: 'http://127.0.0.1:3100',
      shot: async () => {},
    }),
    /Azure OCR must not fall back to local tesseract/,
  );
});

test('checkOcr rejects when PostgreSQL returns wrong vector dimension or missing keywords', async () => {
  const instance = {
    pipe() {
      return JSON.stringify({
        pdf: dummyPdfB64,
        engine: 'tesseract',
        textHash: localHash,
        local: localHash,
      });
    },
    compose() {
      return `1|1|512|1|${localHash}|1\n`;
    },
  };

  await assert.rejects(
    () => checkOcr({
      instance,
      item: { id: '44444444-5555-6666-7777-888888888888' },
      engine: 'tesseract',
      api: async () => ({
        json: async () => ({ id: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee', project_id: '44444444-5555-6666-7777-888888888888' }),
      }),
      page: { goto: async () => {} },
      origin: 'http://127.0.0.1:3100',
      shot: async () => {},
      timeoutMs: 150,
      pollIntervalMs: 50,
    }),
    /Timeout waiting for indexed and audited OCR result/,
  );
});

test('checkMcp verifies all 7 bundled connectors and reports Repertorium separately', async () => {
  const pipeCalls = [];
  const pageCalls = [];
  const shotCalls = [];

  const reportData = {
    saos__get_judgment: true,
    nsa__get_judgment: true,
    isap__get_act: true,
    krs__get_entity: true,
    'eu-compliance__eu_article': true,
    eureka__get_interpretation: true,
    'eu-sparql__search_by_celex': true,
    repertorium__search_law: true,
  };

  const instance = {
    pipe(script, ...args) {
      pipeCalls.push({ script, args });
      return JSON.stringify(reportData) + '\n';
    },
  };
  const page = {
    async goto(url) {
      pageCalls.push(url);
    },
  };
  const shot = async (slug) => {
    shotCalls.push(slug);
  };

  const result = await checkMcp({
    instance,
    page,
    origin: 'http://127.0.0.1:3100',
    shot,
  });

  assert.equal(pipeCalls.length, 1);
  assert.deepEqual(pipeCalls[0].args, ['exec', '-T', 'backend', 'sh', '-ec', '. /run/patron/env; exec node - --report']);
  assert.deepEqual(pageCalls, ['http://127.0.0.1:3100/account/connectors']);
  assert.deepEqual(shotCalls, ['connectors']);
  assert.equal(Object.keys(result.bundled).length, 7);
  assert.ok(Object.values(result.bundled).every(v => v === true));
  assert.equal(result.repertorium, true);
  assert.deepEqual(result.warnings, []);
});

test('checkMcp records WARN (external outage) for 1-2 external public portals without failing', async () => {
  const reportData = {
    saos__get_judgment: true,
    nsa__get_judgment: false,
    isap__get_act: true,
    krs__get_entity: true,
    'eu-compliance__eu_article': true,
    eureka__get_interpretation: true,
    'eu-sparql__search_by_celex': true,
    repertorium__search_law: true,
    _kinds: { nsa__get_judgment: 'external_outage' },
    _errors: {
      nsa__get_judgment: 'external_outage (after 3 attempts): [upstream_error] Blad komunikacji z CBOSA (orzeczenia.nsa.gov.pl): socket disconnected',
    },
  };
  const instance = { pipe() { return JSON.stringify(reportData) + '\n'; } };
  const result = await checkMcp({ instance, page: { async goto() {} }, origin: 'http://127.0.0.1:3100', shot: async () => {} });
  assert.equal(result.bundled.nsa__get_judgment, false);
  assert.equal(result.repertorium, true);
  assert.equal(result.warnings.length, 1);
  assert.match(result.warnings[0], /WARN \(external outage\).*CBOSA/);
});

test('checkMcp still hard-fails when eu-compliance, repertorium, tool_not_registered, or >2 portals fail', async () => {
  const base = {
    saos__get_judgment: true,
    nsa__get_judgment: true,
    isap__get_act: true,
    krs__get_entity: true,
    'eu-compliance__eu_article': true,
    eureka__get_interpretation: true,
    'eu-sparql__search_by_celex': true,
    repertorium__search_law: true,
  };
  const run = report => checkMcp({
    instance: { pipe() { return JSON.stringify(report) + '\n'; } },
    page: { async goto() {} },
    origin: 'http://127.0.0.1:3100',
    shot: async () => {},
  });
  // Local eu-compliance cannot be downgraded to external_outage.
  await assert.rejects(
    () => run({ ...base, 'eu-compliance__eu_article': false, _kinds: { 'eu-compliance__eu_article': 'external_outage' }, _errors: { 'eu-compliance__eu_article': 'err' } }),
    /MCP connector read failed: eu-compliance__eu_article/,
  );
  // Repertorium cannot be downgraded to external_outage.
  await assert.rejects(
    () => run({ ...base, repertorium__search_law: false, _kinds: { repertorium__search_law: 'external_outage' }, _errors: { repertorium__search_law: 'err' } }),
    /MCP connector read failed: repertorium__search_law/,
  );
  // Registration failure on NSA is always a hard fail.
  await assert.rejects(
    () => run({ ...base, nsa__get_judgment: false, _kinds: { nsa__get_judgment: 'tool_not_registered' }, _errors: { nsa__get_judgment: 'tool_not_registered: missing' } }),
    /tool_not_registered/,
  );
  // >2 external portals down at once is a hard fail (egress outage).
  await assert.rejects(
    () => run({
      ...base,
      saos__get_judgment: false, nsa__get_judgment: false, isap__get_act: false,
      _kinds: { saos__get_judgment: 'external_outage', nsa__get_judgment: 'external_outage', isap__get_act: 'external_outage' },
      _errors: { saos__get_judgment: 'out1', nsa__get_judgment: 'out2', isap__get_act: 'out3' },
    }),
    /Too many external MCP portals unreachable \(3\/6\)/,
  );
});

test('checkMcp rejects when Repertorium fails and surfaces full error diagnostics', async () => {
  const reportData = {
    saos__get_judgment: true,
    nsa__get_judgment: true,
    isap__get_act: true,
    krs__get_entity: true,
    'eu-compliance__eu_article': true,
    eureka__get_interpretation: true,
    'eu-sparql__search_by_celex': true,
    repertorium__search_law: false,
    _errors: {
      repertorium__search_law: 'tool_not_registered: expected 1 registration for repertorium__search_law, found 0',
    },
  };

  const instance = {
    pipe() {
      return JSON.stringify(reportData) + '\n';
    },
  };
  const page = { async goto() {} };
  const shot = async () => {};

  await assert.rejects(
    () => checkMcp({
      instance,
      page,
      origin: 'http://127.0.0.1:3100',
      shot,
    }),
    /repertorium__search_law -> tool_not_registered/,
  );
});

test('checkMcp rejects if any of the 7 bundled servers fails', async () => {
  const reportData = {
    saos__get_judgment: true,
    nsa__get_judgment: false,
    isap__get_act: true,
    krs__get_entity: true,
    'eu-compliance__eu_article': true,
    eureka__get_interpretation: true,
    'eu-sparql__search_by_celex': true,
    repertorium__search_law: true,
    _errors: {
      nsa__get_judgment: 'external_isError: HTTP 503 upstream timeout',
    },
  };

  const instance = {
    pipe() {
      return JSON.stringify(reportData) + '\n';
    },
  };
  const page = { async goto() {} };
  const shot = async () => {};

  await assert.rejects(
    () => checkMcp({
      instance,
      page,
      origin: 'http://127.0.0.1:3100',
      shot,
    }),
    /MCP connector read failed: nsa__get_judgment -> external_isError: HTTP 503 upstream timeout/,
  );
});

test('checkMcp rejects if report is missing a bundled server', async () => {
  const reportData = {
    saos__get_judgment: true,
    isap__get_act: true,
    krs__get_entity: true,
    'eu-compliance__eu_article': true,
    eureka__get_interpretation: true,
    'eu-sparql__search_by_celex': true,
  };

  const instance = {
    pipe() {
      return JSON.stringify(reportData) + '\n';
    },
  };
  const page = { async goto() {} };
  const shot = async () => {};

  await assert.rejects(
    () => checkMcp({
      instance,
      page,
      origin: 'http://127.0.0.1:3100',
      shot,
    }),
    /Missing bundled MCP operation: nsa__get_judgment/,
  );
});
