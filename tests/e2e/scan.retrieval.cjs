// Feed to "node - <documentUuid> <versionUuid>" in the isolated backend container, after the
// synthetic scan from tests/e2e/scan.cjs was uploaded through the API (PB-037).
// Service-role reads only: doc_chunks of the given document, its real PDF from
// document_versions + downloadFile, and the original chat modules
// extractPdfDocument / uzupelnijStronyZOcr (lib/chat/pdf*, no local rewrites).
//
// Output schema, booleans and numbers only (no content, keys, identifiers):
//   success: [true, pageChunks, vectorDim, noTextPages, ocrPages, vecHits, lexicalHits, positiveControl]
//   failure: [false, failedStage]

const assert = require('node:assert/strict');
const { createServerSupabase } = require('./dist/lib/supabase');
const { loadActiveVersion } = require('./dist/lib/documentVersions');
const { downloadFile } = require('./dist/lib/storage');
const { extractPdfDocument, pageHasText, pdfPageTexts } = require('./dist/lib/chat/pdf');
const { uzupelnijStronyZOcr } = require('./dist/lib/chat/pdf-ocr-fallback');
const { retrieve } = require('./dist/lib/retrieval/retrieval');

const VECTOR_DIM = 384;
const RENT_QUERY = 'Wysokość czynszu lokatorskiego';
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

(async () => {
  const documentId = process.argv[2];
  if (!documentId || !uuidPattern.test(documentId)) {
    console.log(JSON.stringify([false, 0]));
    process.exitCode = 1;
    return;
  }

  let stage = 0;
  try {
    // 1. Page-1 chunks of this document in PostgreSQL: content and vectors.
    stage = 1;
    const db = createServerSupabase();
    const { data: rows, error } = await db
      .from('doc_chunks')
      .select('content, page_no, embedding, embedding_model')
      .eq('document_id', documentId)
      .eq('page_no', 1);
    assert.equal(error, null, 'doc_chunks query error');
    assert.ok(Array.isArray(rows) && rows.length > 0, 'no page-1 chunks');
    const joined = rows.map(r => (typeof r.content === 'string' ? r.content : '')).join(' ');
    assert.ok(joined.includes('76983'), 'missing 76983');
    assert.ok(joined.includes('4287'), 'missing 4287');
    for (const r of rows) {
      const vec = typeof r.embedding === 'string' ? JSON.parse(r.embedding) : r.embedding;
      assert.match(r.embedding_model, /multilingual-e5-small/i);
      assert.ok(Array.isArray(vec) && vec.length === VECTOR_DIM, 'embedding not 384-dim');
      assert.ok(vec.every(Number.isFinite), 'embedding non-finite');
      assert.ok(vec.some(v => v !== 0), 'embedding empty');
    }
    const pageChunks = rows.length;

    // 2. The real PDF from the active version: no text layer on the scan.
    stage = 2;
    const active = await loadActiveVersion(documentId, db);
    assert.ok(active, 'no active version');
    assert.equal(active.version_number, 1);
    assert.equal(active.source, 'upload');
    assert.equal(active.id, process.argv[3]);
    assert.ok(typeof active.storage_path === 'string' && active.storage_path.length > 0, 'no storage path');
    const raw = await downloadFile(active.storage_path);
    assert.ok(raw && raw.byteLength > 0, 'download failed');
    const ext = await extractPdfDocument(raw);
    assert.ok(ext && ext.pageCount, 'pdf extraction failed');
    const strony = pdfPageTexts(ext);
    assert.ok(strony.length > 0, 'no pages');
    const noTextPages = strony.filter(t => !pageHasText(t)).length;
    assert.equal(noTextPages, strony.length, 'unexpected text layer');

    // 3. Chat-side OCR supplementation from the index: pages get their text.
    stage = 3;
    const after = await uzupelnijStronyZOcr(ext, documentId, db);
    assert.match(after.text, /strony 1 .*z rozpoznania OCR przy wgraniu/);
    const stronyAfter = pdfPageTexts(after);
    assert.equal(stronyAfter.length, strony.length, 'page count changed');
    let ocrPages = 0;
    for (let i = 0; i < strony.length; i++) {
      const filled = !pageHasText(strony[i]) && pageHasText(stronyAfter[i] ?? '');
      if (!pageHasText(strony[i])) assert.ok(filled, 'page not filled from OCR');
      if (filled) ocrPages++;
    }
    const tekstPo = stronyAfter.join(' ');
    assert.ok(tekstPo.includes('76983'), 'ocr text missing 76983');
    assert.ok(tekstPo.includes('4287'), 'ocr text missing 4287');

    // 4. Semantic hit: vector engine only, no BM25, events, graph, reranks.
    stage = 4;
    const vecOnly = {
      vec: true, bm25: false, graph: false, dualSimilarity: false, event: false,
      documentIds: [documentId],
    };
    const hits = await retrieve(RENT_QUERY, 1, vecOnly);
    assert.equal(hits.length, 1, 'no semantic hit');
    assert.equal(hits[0].documentId, documentId, 'wrong document');
    assert.equal(hits[0].pageNo, 1);
    assert.equal(hits[0].chunkIndex, 0);

    // 5. A query sharing no words must find nothing through BM25 alone.
    stage = 5;
    const bm25Only = {
      vec: false, bm25: true, graph: false, dualSimilarity: false, event: false,
      documentIds: [documentId],
    };
    const lexical = await retrieve(RENT_QUERY, 1, bm25Only);
    assert.equal(lexical.length, 0, 'paraphrase also matched BM25');
    const control = await retrieve('76983', 1, bm25Only);
    assert.equal(control[0]?.documentId, documentId, 'missing BM25 control');

    console.log(JSON.stringify([true, pageChunks, VECTOR_DIM, noTextPages, ocrPages, hits.length, lexical.length, control.length]));
  } catch {
    console.log(JSON.stringify([false, stage]));
    process.exitCode = 1;
  }
})();
