import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import reads from './reads.cjs';

const scanScript = readFileSync(new URL('./scan.cjs', import.meta.url), 'utf8');
const readsScript = readFileSync(new URL('./reads.cjs', import.meta.url), 'utf8');

export async function checkOcr({
  instance,
  item,
  engine,
  api,
  page,
  origin,
  shot,
  timeoutMs = 120000,
  pollIntervalMs = 1000,
}) {
  assert.ok(
    engine === 'azure' || engine === 'tesseract',
    `Invalid OCR engine '${engine}', expected 'azure' or 'tesseract'`,
  );
  assert.ok(item && typeof item.id === 'string' && item.id, 'item with valid id is required');
  assert.ok(typeof api === 'function', 'api function is required');
  assert.ok(page && typeof page.goto === 'function', 'page with goto is required');
  assert.ok(typeof origin === 'string' && origin, 'origin is required');
  assert.ok(typeof shot === 'function', 'shot function is required');
  assert.ok(instance && typeof instance.pipe === 'function', 'instance.pipe is required');
  assert.ok(instance && typeof instance.compose === 'function', 'instance.compose is required');

  const rawFixture = instance.pipe(scanScript, 'exec', '-T', 'backend', 'node', '-', engine);
  let scanData;
  try {
    scanData = JSON.parse(typeof rawFixture === 'string' ? rawFixture.trim() : String(rawFixture).trim());
  } catch {
    throw new Error('Malformed scan fixture output from backend');
  }

  assert.equal(scanData.engine, engine, `Expected OCR engine ${engine}, got ${scanData.engine}`);
  assert.ok(typeof scanData.pdf === 'string' && scanData.pdf.length > 0, 'Missing PDF base64 payload');
  assert.ok(typeof scanData.textHash === 'string' && /^[a-f0-9]{64}$/.test(scanData.textHash), 'Invalid textHash in scan data');

  const pdfBytes = Buffer.from(scanData.pdf, 'base64');
  assert.equal(pdfBytes.subarray(0, 5).toString('latin1'), '%PDF-', 'Scan payload must be valid PDF');

  if (engine === 'azure' && scanData.local) {
    assert.notEqual(scanData.textHash, scanData.local, 'Azure OCR must not fall back to local tesseract');
  }

  const form = new FormData();
  form.set('file', new Blob([pdfBytes], { type: 'application/pdf' }), `skan-${engine}.pdf`);
  const response = await api('/projects/' + item.id + '/documents', 201, form);
  const doc = await response.json();
  assert.ok(doc && typeof doc.id === 'string' && /^[a-f0-9-]{36}$/.test(doc.id), 'Uploaded document record must have an id');
  assert.equal(doc.project_id, item.id, 'Uploaded document project_id mismatch');

  const sql = `select count(*), count(embedding), min(extensions.vector_dims(embedding)),
    min(page_no), min(encode(sha256(convert_to(regexp_replace(btrim(content),
    '[[:space:]]+', ' ', 'g'), 'UTF8')), 'hex')),
    count(case when content like '%76983%' and content like '%4287%' then 1 end)
    from public.doc_chunks
    where document_id='${doc.id}' and exists (select 1 from public.audit_log
      where document_id='${doc.id}' and event_type='input_security_scan')`;

  const deadline = Date.now() + timeoutMs;
  let verifiedRow = null;
  do {
    const rawRow = instance.compose('exec', '-T', 'db', 'psql', '-XAt', '--set', 'ON_ERROR_STOP=1', '-U', 'postgres', '-c', sql);
    const row = typeof rawRow === 'string' ? rawRow.trim() : String(rawRow).trim();
    if (row && !row.startsWith('0|') && row.includes('|')) {
      const [segments, vectors, dimension, pageNo, digest, hasKeywords] = row.split('|');
      if (Number(segments) >= 1 && Number(vectors) >= 1 && dimension === '384' && pageNo === '1') {
        assert.ok(Number(hasKeywords) >= 1, 'Indexed chunk content must contain keywords 76983 and 4287');
        if (engine === 'azure') {
          if (scanData.local) {
            assert.notEqual(digest, scanData.local, 'Ingest used backup OCR engine instead of Azure');
          }
          assert.equal(digest, scanData.textHash, 'Indexed text digest does not match Azure OCR reference');
        } else {
          assert.equal(digest, scanData.textHash, 'Indexed text digest does not match Tesseract OCR reference');
        }
        verifiedRow = {
          segments: Number(segments),
          vectors: Number(vectors),
          dimension: Number(dimension),
          pageNo: Number(pageNo),
          digest,
        };
        break;
      }
    }
    if (Date.now() >= deadline) break;
    await delay(pollIntervalMs);
  } while (Date.now() < deadline);

  if (!verifiedRow) {
    throw new Error(`Timeout waiting for indexed and audited OCR result for document ${doc.id} (engine: ${engine})`);
  }

  await page.goto(origin + '/projects/' + item.id);
  await shot(`ocr-${engine}`);

  return {
    documentId: doc.id,
    engine,
    ...verifiedRow,
  };
}

export async function checkMcp({ instance, page, origin, shot }) {
  assert.ok(instance && typeof instance.pipe === 'function', 'instance.pipe is required');
  assert.ok(page && typeof page.goto === 'function', 'page with goto is required');
  assert.ok(typeof origin === 'string' && origin, 'origin is required');
  assert.ok(typeof shot === 'function', 'shot function is required');

  const rawReport = instance.pipe(readsScript, 'exec', '-T', 'backend', 'sh', '-ec',
    '. /run/patron/env; exec node - --report');
  let report;
  try {
    report = JSON.parse(typeof rawReport === 'string' ? rawReport.trim() : String(rawReport).trim());
  } catch {
    throw new Error('Malformed MCP report from backend');
  }

  const bundledOps = Object.keys(reads.operations).filter(name => {
    const [server] = name.split('__');
    return reads.bundled.includes(server);
  });
  assert.equal(bundledOps.length, 7, 'Expected exactly 7 bundled MCP operations');

  const bundledResults = {};
  const failedOps = [];
  const outageWarnings = [];
  const externalPortals = new Set(reads.externalPublicPortals ?? []);

  for (const op of bundledOps) {
    assert.ok(Object.hasOwn(report, op), `Missing bundled MCP operation: ${op}`);
    const passed = report[op] === true;
    bundledResults[op] = passed;
    const [server] = op.split('__');
    const kind = report._kinds?.[op];
    const errDetail = report._errors?.[op];
    if (passed) {
      console.log(`${op}: true`);
    } else if (kind === 'external_outage' && externalPortals.has(server) && errDetail) {
      const warn = `${op} -> WARN (external outage): ${errDetail}`;
      outageWarnings.push(warn);
      console.warn(warn);
    } else {
      console.log(`${op}: false${errDetail ? ' (' + errDetail + ')' : ''}`);
      failedOps.push(op);
    }
  }

  const repertoriumOp = 'repertorium__search_law';
  assert.ok(Object.hasOwn(report, repertoriumOp), `Missing Repertorium MCP operation: ${repertoriumOp}`);
  const repertoriumPassed = report[repertoriumOp] === true;
  console.log(`${repertoriumOp}: ${repertoriumPassed}${!repertoriumPassed && report._errors?.[repertoriumOp] ? ' (' + report._errors[repertoriumOp] + ')' : ''}`);
  if (!repertoriumPassed) failedOps.push(repertoriumOp);

  await page.goto(origin + '/account/connectors');
  await shot('connectors');

  // If >2 external portals fail simultaneously, treat as a runner/egress outage rather than a single portal issue.
  if (outageWarnings.length > 2) {
    throw new Error(`Too many external MCP portals unreachable (${outageWarnings.length}/6): ${outageWarnings.join(' | ')}`);
  }

  if (failedOps.length) {
    const details = failedOps.map(op => report._errors?.[op] ? `${op} -> ${report._errors[op]}` : op).join(' | ');
    throw new Error(`MCP connector read failed: ${details}`);
  }

  return {
    bundled: bundledResults,
    repertorium: repertoriumPassed,
    warnings: outageWarnings,
  };
}
