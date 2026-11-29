#!/usr/bin/env node
'use strict';
// External PATRON_OCR_CMD bridge; independent of installed Patron resources.
const fs = require('node:fs');

async function convert(input, env = process.env) {
  if (!input) throw new Error('OCR input path is required.');
  const endpoint = new URL(env.PATRON_OCR_SERVICE_URL || '');
  if (!['http:', 'https:'].includes(endpoint.protocol) || endpoint.username || endpoint.password) {
    throw new Error('Invalid private OCR service endpoint.');
  }
  let token = env.PATRON_OCR_SERVICE_TOKEN;
  if (env.PATRON_OCR_SERVICE_TOKEN_FILE) {
    try {
      token = fs.readFileSync(env.PATRON_OCR_SERVICE_TOKEN_FILE, 'utf8').replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, '');
    } catch {
      throw new Error('Private OCR service token file is unreadable.');
    }
  }
  if (!token) throw new Error('Private OCR service token is missing.');
  if (typeof token !== 'string' || token.length < 32 || /[^!-~]/u.test(token)) {
    throw new Error('Private OCR service token must contain at least 32 visible ASCII characters.');
  }
  const response = await fetch(endpoint, {
    method: 'POST', redirect: 'error',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/octet-stream' },
    body: fs.readFileSync(input), signal: AbortSignal.timeout(60 * 60 * 1000),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(typeof result.error === 'string' ? result.error : `OCR service HTTP ${response.status}`);
  if (result.engine !== 'azure-adi-layout' || result.cloud !== true || !result.markdown?.trim()) {
    throw new Error('OCR service returned an invalid or empty document.');
  }
  return result;
}

module.exports = { convert };
if (require.main === module) {
  convert(process.argv[2]).then(result => {
    process.stderr.write(`Azure ADI cloud OCR: ${result.pages} pages; cache=${result.cached}\n`);
    process.stdout.write(result.markdown);
  }).catch(error => {
    process.stderr.write(`OCR failed: ${error.message}\n`);
    process.exitCode = 1;
  });
}
