import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { accounts, loopback } from '../../runtime/accounts.mjs';
import { restartBackend } from '../../runtime/up.mjs';

export async function uploadScan({config,pipe,compose}, item) {
  const {session} = accounts(config);
  const {token} = await session();
  const fixture = pipe(readFileSync('tests/e2e/scan.cjs'),'exec','-T','backend','node','-');
  const {pdf,azure,local} = JSON.parse(fixture);
  const bytes = Buffer.from(pdf,'base64');
  assert.ok(bytes.subarray(0,5).toString() === '%PDF-');
  assert.ok(azure !== local && /^[a-f0-9]{64}$/.test(azure));
  const form = new FormData();
  form.set('file',new Blob([bytes],{type:'application/pdf'}),'zalacznik.pdf');
  const url = loopback(config.SUPABASE_PORT || '8800') + '/backend/projects/' + item.id + '/documents';
  const response = await fetch(url,{
    method:'POST',headers:{authorization:'Bearer ' + token},body:form,redirect:'error',
    signal:AbortSignal.timeout(180000),
  });
  assert.equal(response.status,201,'Scan upload');
  const doc = await response.json();
  assert.ok(doc.status === 'ready' && doc.project_id === item.id && doc.page_count === 1);
  assert.ok(doc.current_version_id && doc.size_bytes === bytes.length && doc.security?.report_id);
  assert.ok(doc.security.action === 'allowed' && doc.security_status === 'allowed');
  assert.ok(doc.security.report_id === doc.security_report_id);
  assert.ok(/^[a-f0-9-]{36}$/.test(doc.id));
  const sql = `select count(*), count(embedding), min(extensions.vector_dims(embedding)),
    min(page_no), min(encode(sha256(convert_to(regexp_replace(btrim(content),
    '[[:space:]]+', ' ', 'g'), 'UTF8')), 'hex')) from public.doc_chunks
    where document_id='${doc.id}' and exists (select 1 from public.audit_log
      where document_id='${doc.id}' and event_type='input_security_scan')`;
  // The actual Patron queue is asynchronous. Do not start a second indexing job.
  const deadline = Date.now() + 120000;
  do {
    const row = compose('exec','-T','db','psql','-XAt','--set','ON_ERROR_STOP=1','-U','postgres','-c',sql).trim();
    if (!row.startsWith('0|')) {
      const [segments,vectors,dimension,page,digest] = row.split('|');
      assert.ok(segments === '1' && vectors === '1' && dimension === '384' && page === '1');
      assert.ok(digest !== local,'Ingest used the backup OCR engine');
      assert.ok(digest === azure,'Indexed text differs from Azure');
      console.log('Verified scanned PDF, upload V1, input audit, Azure OCR and persisted 384D vector');
      return {id:doc.id,version:doc.current_version_id};
    }
    await delay(1000);
  } while (Date.now() < deadline);
  throw new Error('No indexed and audited OCR result');
}

export function verifyRetrieval(instance,doc) {
  restartBackend(instance);
  const result = instance.pipe(readFileSync('tests/e2e/scan.retrieval.cjs'),'exec','-T',
    '-e','PATRON_DB_PATH=/proc/no-server-sqlite','backend','node','-',doc.id,doc.version);
  assert.deepEqual(JSON.parse(result),[true,1,384,1,1,1,0,1]);
  console.log('Verified V1 after restart, OCR warning in chat, semantic hit and BM25 controls');
}
