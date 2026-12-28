import test from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';

const read = file => readFileSync('patron/' + file, 'utf8');

test('packaging diff is exactly the two approved Dockerfile edits', () => {
  const expected = {
    backend: read('backend/Dockerfile').replaceAll('FROM node:20-bookworm-slim AS ', 'FROM node:22-bookworm-slim AS '),
    frontend: read('frontend/Dockerfile').replace('COPY . .\n', 'COPY . .\nCOPY .patron-workflows.input /backend/src/lib/builtinWorkflows.ts\n'),
  };
  assert.equal(expected.backend.match(/FROM node:22-bookworm-slim AS /g)?.length, 2);
  assert.match(read('frontend/src/app/components/workflows/builtinWorkflows-parity.test.ts'), /from "(?:\.\.\/){5}backend\/src\/lib\/builtinWorkflows"/);
  const patch = resolve('changes/docker.patch');
  execFileSync('git', ['-C', 'patron', 'apply', '--check', '--whitespace=error', patch]);
  const files = execFileSync('git', ['-C', 'patron', 'apply', '--numstat', patch], {encoding:'utf8'}).trim().split('\n');
  assert.deepEqual(files, ['2\t2\tbackend/Dockerfile', '1\t0\tfrontend/Dockerfile']);
  for (const [service, content] of Object.entries(expected)) {
    const actual = execFileSync('patch', ['-s', '-p1', '--batch', '-o', '-', service + '/Dockerfile'], {
      cwd:'patron', input: readFileSync(patch, 'utf8').split(/(?=^diff --git )/m).find(chunk => chunk.startsWith('diff --git a/' + service + '/')),
      encoding:'utf8',
    });
    assert.equal(actual, content);
  }
});
