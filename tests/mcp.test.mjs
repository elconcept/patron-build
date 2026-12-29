import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import reads from './e2e/reads.cjs';
import { checkReads, verifyMcp } from './e2e/mcp.mjs';

const names = Object.keys(reads.operations);
const source = readFileSync(new URL('./e2e/reads.cjs', import.meta.url), 'utf8');
const report = values => JSON.stringify(Object.fromEntries(names.map((name, i) => [name, values(i)]))) + '\n';
const ok = report(() => true);
const body = ok.trimEnd();

function rejects(raw, secret) {
  assert.throws(() => checkReads(raw), error => {
    const message = String(error?.message ?? error);
    if (typeof raw === 'string' && raw.trim()) assert.ok(!message.includes(raw.trim()));
    if (secret) assert.ok(!message.includes(secret));
    return true;
  });
}

test('checkReads returns the eight operation names in order', () => {
  assert.equal(names.length, 8);
  assert.deepEqual(checkReads(ok), names);
});

test('checkReads rejects missing, false, duplicate, foreign and malformed results', () => {
  rejects(undefined);
  rejects(false);
  rejects(null);
  rejects('');
  rejects(report(i => i !== 0));
  rejects(report(i => i === 0 ? 'true' : true));
  rejects(body.slice(0, -1) + `,"${names[0]}":true}\n`);
  rejects(body.slice(0, -1) + ',"obca__nazwa":true}\n', 'obca__nazwa');
  rejects(JSON.stringify(Object.fromEntries(names.slice(0, -1).map(name => [name, true]))) + '\n');
  rejects('{"ZNACZNIK": trux}', 'ZNACZNIK');
  rejects(ok + 'ZNACZNIK\n', 'ZNACZNIK');
});

test('verifyMcp pipes reads.cjs into the backend and returns the names', () => {
  const calls = [];
  const pipe = (...args) => {
    calls.push(args);
    return ok;
  };
  assert.deepEqual(verifyMcp({ pipe }), names);
  assert.deepEqual(calls, [[source, 'exec', '-T', 'backend', 'node', '-', '--report']]);
});

test('verifyMcp rejects a report with only seven of eight results', () => {
  const falseLast = report(i => i !== names.length - 1);
  assert.throws(() => verifyMcp({ pipe: () => falseLast }));
  const missing = JSON.stringify(Object.fromEntries(names.slice(0, -1).map(name => [name, true]))) + '\n';
  assert.throws(() => verifyMcp({ pipe: () => missing }));
});
