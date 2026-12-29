// Feed to "node -" in the isolated backend container (no host execution).
const assert = require('node:assert/strict');
const { createServerSupabase } = require('./dist/lib/supabase');
const { indexDocument } = require('./dist/lib/retrieval/indexer');
const { retrieve } = require('./dist/lib/retrieval/retrieval');

const [stage, id1, id2] = process.argv.slice(2);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const userId = `test-pb050-${id1}-${id2}`;
const text1 = '[Page 1]\nNajemca wnosi comiesięczną opłatę za mieszkanie. Umowa najmu obowiązuje od pierwszego dnia miesiąca. Dnia 12.03.2025 r. zapłata kwoty 4287 zł nastąpiła na podstawie art. 659 k.c. oraz wyroku III CZP 11/13. Roszczenie dotyczące 32016R0679.\n\n[Page 2]\nNumer kontrolny dokumentu wynosi 76983. Wszelkie zmiany wymagają formy pisemnej.';
const text2 = 'W laboratorium odnotowano wzrost temperatury wody podczas pomiaru ciśnienia. Wynik badania zapisano w protokole. Dnia 14.06.2026 r. zapłata kwoty 850 zł za badanie, sygn. III CZP 11/13. Roszczenie dotyczące 32016R0679.';
const db = createServerSupabase();

async function check(result, label) {
  assert.equal(result.error, null, label);
  return result.data;
}

function requireArgs() {
  assert.ok(['index', 'retrieve', 'cleanup'].includes(stage), 'stage');
  assert.ok(uuid.test(id1 || '') && uuid.test(id2 || ''), 'synthetic UUID arguments');
  assert.notEqual(id1, id2);
}

function checkRows(rows, expected, text) {
  assert.deepEqual(rows.map(r => r.chunk_index), rows.map((_, i) => i));
  assert.equal(rows.length, expected);
  for (const r of rows) {
    assert.ok(typeof r.content === 'string' && r.content.length > 0);
    assert.ok(Number.isInteger(r.source_offset_start) && Number.isInteger(r.source_offset_end));
    assert.ok(r.source_offset_start >= 0 && r.source_offset_start < r.source_offset_end);
    assert.ok(r.source_offset_end <= text.length);
    assert.ok(typeof r.embedding_model === 'string' && /e5/i.test(r.embedding_model));
    const vec = typeof r.embedding === 'string' ? JSON.parse(r.embedding) : r.embedding;
    assert.ok(Array.isArray(vec) && vec.length === 384 && vec.every(Number.isFinite));
  }
}

async function index() {
  await check(await db.from('documents').insert([
    { id: id1, user_id: userId, filename: 'pb050-synthetic-1.txt', file_type: 'txt' },
    { id: id2, user_id: userId, filename: 'pb050-synthetic-2.txt', file_type: 'txt' },
  ]), 'insert synthetic documents');
  const first1 = await indexDocument(id1, text1);
  const first2 = await indexDocument(id2, text2);
  const again1 = await indexDocument(id1, text1);
  const again2 = await indexDocument(id2, text2);
  assert.ok(first1.entities && first1.events && first1.edges);
  assert.ok(first2.entities && first2.events);
  assert.equal(again1.chunks, first1.chunks);
  assert.equal(again2.chunks, first2.chunks);
  const rows = await check(await db.from('doc_chunks')
    .select('document_id,chunk_index,content,page_no,source_offset_start,source_offset_end,embedding_model,embedding')
    .in('document_id', [id1, id2]), 'read doc_chunks');
  const byDoc = id => rows.filter(r => r.document_id === id).sort((a, b) => a.chunk_index - b.chunk_index);
  const d1 = byDoc(id1), d2 = byDoc(id2);
  assert.equal(rows.length, d1.length + d2.length);
  checkRows(d1, again1.chunks, text1);
  checkRows(d2, again2.chunks, text2);
  assert.deepEqual(d1.map(r => r.page_no), [1, 2]);
  assert.match(d1[0].content, /Najemca/);
  assert.match(d1[1].content, /76983/);
  assert.ok(d2.every(r => r.page_no === null));
  console.log(JSON.stringify({ stage, ok: true }));
}

async function search() {
  const vectorOnly = { bm25: false, graph: false, dualSimilarity: false, event: false };
  const semantic = await retrieve('Kto uiszcza czynsz za lokal?', 1,
    { ...vectorOnly, vec: true, documentIds: [id2, id1] });
  assert.equal(semantic.length, 1);
  assert.equal(semantic[0].documentId, id1);
  assert.equal(semantic[0].chunkIndex, 0);
  const bm25 = await retrieve('76983', 3,
    { ...vectorOnly, vec: false, bm25: true, documentIds: [id1, id2] });
  assert.ok(bm25.some(h => h.documentId === id1 && h.chunkIndex === 1));
  const regular = await retrieve('76983', 5, { documentIds: [id1, id2] });
  assert.ok(regular.some(h => h.documentId === id1 && h.chunkIndex === 1));
  assert.ok(regular.every(h => h.documentId === id1 || h.documentId === id2));
  const query = 'zapłata 4287 zł III CZP 11/13';
  const options = {documentIds:[id1,id2]};
  const concurrent = await Promise.all([retrieve(query, 5, options), retrieve(query, 5, options)]);
  assert.deepEqual(concurrent[0],concurrent[1]);
  // Use only the synthetic fixtures to compare the original in-memory algorithm.
  process.env.PATRON_DB_BACKEND = 'sqlite';
  process.env.PATRON_DB_PATH = ':memory:';
  await indexDocument(id1,text1);
  await indexDocument(id2,text2);
  const order = rows => rows.map(({documentId,chunkIndex,pageNo,score}) => [documentId,chunkIndex,pageNo,score]);
  assert.deepEqual(order(concurrent[0]),order(await retrieve(query,5,options)));
  assert.deepEqual(order(regular),order(await retrieve('76983',5,options)));
  const indexes = hits => hits.map(h => ({ chunkIndex: h.chunkIndex }));
  console.log(JSON.stringify({
    stage, ok: true, semantic: indexes(semantic), bm25: indexes(bm25), regular: indexes(regular),
  }));
}

async function cleanup() {
  // Exercise an already populated ranking cache across updates and removals.
  const find = value => retrieve(value, 3, {
    documentIds: [id1, id2], bm25: true, vec: false, graph: false,
    dualSimilarity: false, event: false,
  });
  assert.equal((await find('76983'))[0]?.documentId, id1);
  await indexDocument(id1, text1.replace('76983', '18542'));
  assert.equal((await find('76983')).length, 0);
  assert.equal((await find('18542'))[0]?.documentId, id1);
  const deleted = await check(await db.from('documents').delete()
    .in('id', [id1, id2]).eq('user_id', userId).select('id'), 'delete synthetic documents');
  assert.equal(deleted.length, 2);
  const docs = await check(await db.from('documents').select('id').in('id', [id1, id2]), 'confirm documents');
  assert.equal(docs.length, 0);
  const chunks = await check(await db.from('doc_chunks').select('id').in('document_id', [id1, id2]), 'confirm cascade');
  assert.equal(chunks.length, 0);
  const ranking = await check(await db.from('doc_search_state').select('document_id').in('document_id',[id1,id2]), 'confirm graph cascade');
  assert.equal(ranking.length,0);
  assert.equal((await find('18542')).length, 0);
  console.log(JSON.stringify({ stage, ok: true }));
}

(async () => {
  requireArgs();
  if (stage === 'index') return index();
  if (stage === 'retrieve') return search();
  return cleanup();
})().catch(error => {
  console.log(JSON.stringify({ stage: stage || null, ok: false, code:error.name, line:error.stack?.match(/\[stdin\]:(\d+)/)?.[1] }));
  process.exitCode = 1;
});
