import test from 'node:test';
import { strict as assert } from 'node:assert';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { checkInputs } from '../tools/guard.mjs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const read = file => readFileSync('patron/' + file, 'utf8');

const model = 'Xenova/multilingual-e5-small';
const revision = '761b726dd34fb83930e26aab4e9ac3899aa1fa78';
const weights = {
  'config.json': 'cb99455288675345e1a4f411438d5d0adbba5fbd3a67ea4fb03c015433b996c1',
  'onnx/model.onnx': '4aa845c27760e06e9a686b9d8b5d440eae4b6612cd09e5b522b716d3941f77ff',
  'special_tokens_map.json': 'd05497f1da52c5e09554c0cd874037a083e1dc1b9cfd48034d1c717f1afc07a7',
  'tokenizer.json': '0b44a9d7b51c3c62626640cda0e2c2f70fdacdc25bbbd68038369d14ebdf4c39',
  'tokenizer_config.json': 'a1d6bc8734a6f635dc158508bef000f8e2e5a759c7d92f984b2c86e5ff53425b',
};
const embed = ['ENV PATRON_EMBED_MODELS_PATH=/opt/models',
  'RUN mkdir -p /opt/models/Xenova/multilingual-e5-small/onnx',
  ...Object.entries(weights).map(([name, hash]) =>
    `ADD --checksum=sha256:${hash} --chmod=0444 https://huggingface.co/${model}/resolve/${revision}/${name} /opt/models/${model}/${name}`),
].join('\n');

test('packaging diff matches only NODE, WORKFLOWS, EMBED, OCR and PUBLIC-URL', () => {
  const expected = {
    backend: read('backend/Dockerfile').replaceAll('FROM node:20-bookworm-slim AS ', 'FROM node:22-bookworm-slim AS ')
      .replace('ca-certificates curl ', 'ca-certificates curl tesseract-ocr tesseract-ocr-pol tesseract-ocr-eng ')
      .replace('USER patron\n', [embed, 'COPY ocr.cjs ./ocr.cjs',
        'ENV PATRON_OCR_CMD="node /app/ocr.cjs {input}"', 'USER patron', ''].join('\n')),
    frontend: read('frontend/Dockerfile').replace('COPY . .\n', 'COPY . .\nCOPY .patron-workflows.input /backend/src/lib/builtinWorkflows.ts\n')
      .replace('public ./public\n', 'public ./public\nCOPY --chown=patron:patron public-origin.cjs ./\n')
      .replace('CMD ["node", "server.js"]', 'CMD ["sh", "-ec", "node public-origin.cjs && exec node server.js"]'),
  };
  assert.equal(expected.backend.match(/FROM node:22-bookworm-slim AS /g)?.length, 2);
  assert.match(read('frontend/src/app/components/workflows/builtinWorkflows-parity.test.ts'), /from "(?:\.\.\/){5}backend\/src\/lib\/builtinWorkflows"/);
  const patch = resolve('changes/docker.patch');
  execFileSync('git', ['-C', 'patron', 'apply', '--check', '--whitespace=error', patch]);
  const files = execFileSync('git', ['-C', 'patron', 'apply', '--numstat', patch], {encoding:'utf8'}).trim().split('\n');
  assert.deepEqual(files, ['12\t3\tbackend/Dockerfile', '3\t1\tfrontend/Dockerfile']);
  for (const [service, content] of Object.entries(expected)) {
    const actual = execFileSync('patch', ['-s', '-p1', '--batch', '-o', '-', service + '/Dockerfile'], {
      cwd:'patron', input: readFileSync(patch, 'utf8').split(/(?=^diff --git )/m).find(chunk => chunk.startsWith('diff --git a/' + service + '/')),
      encoding:'utf8',
    });
    assert.equal(actual, content);
  }
});

test('a changed model checksum blocks preparation', t => {
  const temp = mkdtempSync(join(tmpdir(), 'e5-input-'));
  t.after(() => rmSync(temp, {recursive:true, force:true}));
  cpSync('changes', temp, {recursive:true});
  const path = join(temp, 'docker.patch');
  const content = readFileSync(path, 'utf8');
  assert.ok(content.includes(weights['onnx/model.onnx']));
  writeFileSync(path, content.replace(weights['onnx/model.onnx'], '0'.repeat(64)));
  assert.throws(() => checkInputs('patron', temp), /docker.patch/);
});
