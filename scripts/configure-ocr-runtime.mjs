#!/usr/bin/env node
// Package the local OCR engine and language data used by ocrRunner.ts.
// Call after prepare-dockerfiles.sh; PDF rendering is supplied by configure-ocr.mjs.
import fs from 'node:fs';
import path from 'node:path';

const root = process.argv[2];
if (!root) throw new Error('Usage: configure-ocr-runtime.mjs <temporary-patron-checkout>');
const file = path.join(root, 'backend/Dockerfile.build');
let source = fs.readFileSync(file, 'utf8');
const anchor = '        libreoffice-core libreoffice-writer fonts-liberation \\';
const patched = `${anchor}\n        tesseract-ocr tesseract-ocr-pol tesseract-ocr-eng \\`;
if (!source.includes(patched)) {
  if (source.split(anchor).length !== 2) throw new Error('Expected one runtime OCR dependency anchor');
  source = source.replace(anchor, patched);
}
const envAnchor = 'ENV NODE_ENV=production \\\n    PORT=3001';
const envPatched = `${envAnchor}\nENV PATRON_OCR_CMD="tesseract {input} stdout -l pol+eng"`;
if (!source.includes(envPatched)) {
  if (source.split(envAnchor).length !== 2) throw new Error('Expected one OCR environment anchor');
  source = source.replace(envAnchor, envPatched);
}
const userAnchor = 'USER patron';
const runtimeCheck = '# Fail the image build when the engine or Polish language data is absent.\nRUN tesseract --list-langs | grep -qx pol && tesseract --list-langs | grep -qx eng\n';
if (!source.includes(runtimeCheck)) {
  if (source.split(userAnchor).length !== 2) throw new Error('Expected one runtime OCR smoke-test anchor');
  source = source.replace(userAnchor, `${runtimeCheck}${userAnchor}`);
}
// The upstream instruction file is required in images and makes deployments auditable.
const notices = 'COPY LICENSE NOTICE /usr/share/doc/patron/';
if (!source.includes('COPY AGENTS.md /app/AGENTS.md')) {
  if (source.split(notices).length !== 2) throw new Error('Expected bundled license notices before copying AGENTS.md');
  source = source.replace(notices, `${notices}\nCOPY AGENTS.md /app/AGENTS.md`);
}
fs.copyFileSync(path.join(root, 'AGENTS.md'), path.join(root, 'backend/AGENTS.md'));
fs.writeFileSync(file, source);
console.log('Configured local Tesseract OCR runtime with Polish and English language data.');
