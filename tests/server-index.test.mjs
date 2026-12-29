import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, appendFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { prepare, verifyChanges } from '../tools/guard.mjs';

test('PG-INDEX preserves three readers, desktop ranking and approved schema boundaries', t => {
  const temp = mkdtempSync(join(tmpdir(), 'index-test-'));
  t.after(() => rmSync(temp, {recursive:true, force:true}));
  const copy = join(temp, 'copy');
  prepare(copy);
  for (const name of ['lib/chat/pdf-ocr-fallback.ts','lib/chat/tool-dispatch.ts','routes/tabular.ts',
    'lib/retrieval/dualSimilarity.ts','lib/retrieval/events.ts','lib/retrieval/embeddings.ts','lib/db/schema.sqlite.ts']) {
    const path = 'backend/src/' + name;
    assert.deepEqual(readFileSync(join(copy,path)), readFileSync('patron/' + path));
  }
  const sql = readFileSync(join(copy,'backend/schema.sql'),'utf8').split('-- PG-INDEX\n')[1];
  assert.ok(sql);
  assert.match(sql,/embedding extensions\.vector\(384\)/);
  assert.match(sql,/references public\.documents\(id\) on delete cascade/);
  assert.match(sql,/unique \(document_id, chunk_index\)/);
  assert.match(sql,/for update/);
  assert.deepEqual(sql.match(/grant [^;]+;/gi).map(line => line.replace(/\s+/g,' ')), [
    'grant select, insert, delete on public.doc_chunks, public.doc_search_state to service_role;',
    'grant execute on function public.patron_replace_index(uuid, jsonb, jsonb), public.patron_index_delta(jsonb) to service_role;',
  ]);
  assert.doesNotMatch(sql,/security definer|\b(?:anon|authenticated|revoke|drop|truncate)\b/i);
  const file = 'backend/src/lib/retrieval/server-index.ts';
  assert.deepEqual(readFileSync(join(copy,file)),readFileSync('changes/server-index.ts'));
  appendFileSync(join(copy,file),'\n// scope changed\n');
  execFileSync('git',['-C',copy,'add',file]);
  assert.throws(() => verifyChanges(copy), /Unexpected copy/);
});
