'use strict';
// Patron calls this command with one rasterized page. stdout is document content.
const { readFile } = require('node:fs/promises');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { setTimeout: sleep } = require('node:timers/promises');
const model = '/documentintelligence/documentModels/prebuilt-read';
const version = '?api-version=2024-11-30';

async function azure(file, env, request, delay) {
  const endpoint = env.AZURE_DOCUMENT_ENDPOINT?.replace(/\/+$/, '');
  const key = env.AZURE_DOCUMENT_KEY;
  if (!key || !/^https:\/\/[a-z\d][a-z\d-]*\.cognitiveservices\.azure\.com$/i.test(endpoint)) return;
  const signal = AbortSignal.timeout(80_000);
  const headers = { 'Ocp-Apim-Subscription-Key': key };
  const options = { signal, redirect: 'error', headers };
  const body = await readFile(file);
  // Only images go to the recognition service, never a document or its text layer.
  if (!body.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))
    && !body.subarray(0,3).equals(Buffer.from('ffd8ff','hex'))
    && !['49492a00','4d4d002a','424d'].some(prefix => body.subarray(0,4).toString('hex').startsWith(prefix))) return;
  const job = await request.fetch(endpoint + model + ':analyze' + version, {
    ...options, method: 'POST', headers: {...headers, 'Content-Type': 'application/octet-stream'}, body,
  });
  await job.body?.cancel();
  if (job.status !== 202) return;
  const url = new URL(job.headers.get('operation-location'));
  if (url.origin !== new URL(endpoint).origin || url.username || url.password || url.hash
    || url.search !== version || !url.pathname.startsWith(model + '/analyzeResults/')
    || !/^[a-zA-Z\d-]+$/.test(url.pathname.slice((model + '/analyzeResults/').length))) return;
  for (let attempt = 0; attempt < 36; attempt++) {
    await delay(2000, undefined, {signal});
    const result = await request.fetch(url.href, options);
    if (!result.ok) { await result.body?.cancel(); return; }
    const data = await result.json();
    if (data.status === 'succeeded') return data.analyzeResult?.content?.trim();
    if (!['running', 'notStarted'].includes(data.status)) return;
  }
}

async function tesseract(file) {
  const { stdout } = await promisify(execFile)('/usr/bin/tesseract', [file, 'stdout', '-l', 'pol+eng'], {
    env: { LANG: 'C.UTF-8', OMP_THREAD_LIMIT: '1' }, timeout: 75_000, maxBuffer: 8 * 1024 * 1024,
  });
  return stdout;
}

async function recognize(file, {env = process.env, request = globalThis, delay = sleep, local = tesseract} = {}) {
  const text = await azure(file, env, request, delay).catch(() => undefined);
  if (text) return { text, engine: 'azure' };
  const backup = await Promise.resolve().then(() => local(file)).catch(() => undefined);
  if (backup?.trim()) return { text: backup.trim(), engine: 'tesseract' };
  throw new Error('OCR returned no text');
}

module.exports = { recognize };
if (require.main === module) {
  recognize(process.argv[2]).then(result => process.stdout.write(result.text)).catch(() => {
    process.stderr.write('OCR returned no text\n');
    process.exitCode = 1;
  });
}
