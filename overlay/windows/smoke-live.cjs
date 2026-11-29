'use strict';
// Synthetic live verification. Run with Electron's Node ABI and already cached
// Azure fixtures, so this does not consume additional OCR pages.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const [backend, profile, fixtures, overlayHome] = process.argv.slice(2).map(value => path.resolve(value));
const origin = 'http://127.0.0.1:3001';
const Database = require(path.join(backend, 'node_modules/better-sqlite3'));
const db = new Database(path.join(profile, 'patron.db'), { readonly: true, fileMustExist: true });
require(path.join(backend, 'node_modules/sqlite-vec')).load(db);
process.env.PATRON_EMBED_MODELS_PATH = path.join(backend, 'models');
process.env.PATRON_EMBED_ALLOW_DOWNLOAD = 'false';
const connection = require(path.join(backend, 'dist/lib/db/sqlite-connection.js'));
connection.getDb = () => db; connection.isVecEnabled = () => true;
const { retrieve } = require(path.join(backend, 'dist/lib/retrieval/retrieval.js'));
const embeddings = require(path.join(backend, 'dist/lib/retrieval/embeddings.js'));
const engine = require(path.join(overlayHome, 'engine.cjs'));
const relay = require(path.join(overlayHome, 'ocr/relay.cjs'));
const privateEnv = engine.parsePrivateEnv(fs.readFileSync(path.join(overlayHome, 'overlay.env'), 'utf8'));
const documents = new Set(), chats = new Set(), tag = 'patron-overlay-smoke-' + Date.now();
const report = {};

async function get(endpoint) {
  const response = await fetch(origin + endpoint, { signal: AbortSignal.timeout(30_000) });
  assert.equal(response.status, 200, endpoint + ' status'); return response.json();
}
async function upload(file, extension) {
  const filename = tag + '-' + extension + '.' + extension;
  const form = new FormData(); form.append('file', new Blob([fs.readFileSync(file)]), filename);
  const response = await fetch(origin + '/single-documents', { method: 'POST', body: form, signal: AbortSignal.timeout(120_000) });
  const result = await response.json();
  const row = db.prepare('select id from documents where filename = ?').get(filename);
  const id = result.id || result.documentId || row?.id;
  if (id) documents.add(id);
  assert.equal(response.status, 201, 'Upload ' + extension + ' status');
  return { id, filename };
}
async function indexed(id, expectedPages) {
  const until = Date.now() + 60_000;
  while (Date.now() < until) {
    const rows = db.prepare('select id, page_no, content from doc_chunks where document_id=? order by chunk_index').all(id);
    const pages = [...new Set(rows.map(row => row.page_no))];
    if (pages.length >= expectedPages && rows.every(row => db.prepare('select rowid from vec_chunks where rowid=?').get(BigInt(row.id)))) return rows;
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  throw Error('Synthetic vector index deadline exceeded');
}
async function chat(model, content, file) {
  const response = await fetch(origin + '/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(150_000),
    body: JSON.stringify({ model, messages: [{ role: 'user', content, ...(file ? { files: [{ filename: file.filename, document_id: file.id }] } : {}) }] }) });
  const stream = await response.text();
  const events = stream.split('\n').filter(line => line.startsWith('data: ') && line.slice(6) !== '[DONE]').flatMap(line => { try { return [JSON.parse(line.slice(6))]; } catch { return []; } });
  const id = events.find(event => event.type === 'chat_id')?.chatId;
  if (id) chats.add(id);
  const text = events.filter(event => event.type === 'content_delta').map(event => event.text || '').join('');
  const errors = events.filter(event => event.type === 'error');
  assert.equal(response.status, 200, model + ' status');
  assert.equal(errors.length, 0, model + ' stream error');
  assert.ok(text.trim(), model + ' visible response');
  return { model, text, documentReads: events.filter(event => event.type === 'doc_read').length, events: [...new Set(events.map(event => event.type))] };
}

(async () => {
  try {
    const health = await get('/health'), status = await get('/api/status'), egress = await get('/api/config/egress'), mcp = await get('/api/security/mcp-status');
    assert.equal(health.ok, true); assert.equal(status.vector.enabled, true); assert.equal(status.ocr.configured, true);
    assert.equal(egress.us_providers.allowed, true); assert.equal(mcp.gateway.active, true); assert.equal(mcp.gateway.mode, 'enforce');
    assert.equal((await get('/user/profile')).tabularModel, 'gemini-4-hydrogen');
    report.services = { health: true, vector: true, ocr: true, usProviders: true, mcpMode: mcp.gateway.mode, tabularModel: 'gemini-4-hydrogen' };
    const filePdf = path.join(fixtures, 'adi-three-pages.pdf'), filePng = path.join(fixtures, 'adi-scan.png');
    const ocr = await relay.convert(filePdf, privateEnv);
    assert.equal(ocr.engine, 'azure-adi-layout'); assert.equal(ocr.cloud, true); assert.equal(ocr.cached, true); assert.equal(ocr.pages, 3);
    for (const page of [1, 2, 3]) assert.ok(ocr.markdown.includes('[Page ' + page + ']'));
    assert.match(ocr.markdown, /Zażółć gęślą jaźń/); assert.match(ocr.markdown, /POLIGON-1-8247/);
    report.azureOcr = { engine: ocr.engine, cached: ocr.cached, pages: ocr.pages, pageMarkers: true, polishText: true };
    const png = await upload(filePng, 'png'), pdf = await upload(filePdf, 'pdf');
    const pngChunks = await indexed(png.id, 1), pdfChunks = await indexed(pdf.id, 3);
    for (const page of [1, 2, 3]) assert.ok(pdfChunks.some(row => row.page_no === page && row.content.includes('POLIGON-' + page + '-8247')), 'OCR code remains on its original PDF page');
    const vector = await embeddings.embedOne('Kwota z syntetycznej strony kontrolnej', 'query'); assert.equal(vector.length, 384);
    const vectorHits = await retrieve('Jaka kwota widnieje na stronie kontrolnej?', 1, { documentIds: [png.id], vec: true, bm25: false, graph: false, dualSimilarity: false, event: false });
    assert.equal(vectorHits[0]?.documentId, png.id, 'Vector retrieval stays within the synthetic PNG'); assert.match(vectorHits[0]?.content || '', /345,67/);
    // Upstream FTS combines tokenized terms with OR; this code shares tokens
    // with the other fixture pages. Verify recall without claiming exact-phrase
    // top-one ranking that this API does not promise.
    const lexical = await retrieve('POLIGON-1-8247', 3, { documentIds: [pdf.id], vec: false, bm25: true, graph: false, dualSimilarity: false, event: false });
    const exactPage = lexical.find(hit => hit.documentId === pdf.id && hit.pageNo === 1 && hit.content.includes('POLIGON-1-8247'));
    assert.ok(exactPage, 'Lexical retrieval includes the correct page and exact OCR code');
    report.retrieval = { embedder: embeddings.EMBED_MODEL, dimension: vector.length, indexedChunks: pngChunks.length + pdfChunks.length, pdfPages: [...new Set(pdfChunks.map(row => row.page_no))], vectorHit: true, lexicalPage: exactPage.pageNo, lexicalExactPageRank: lexical.indexOf(exactPage) + 1 };
    const business = await chat('gpt-business', 'Test techniczny syntetycznego załącznika. Użyj narzędzia read_document, odczytaj dokument i podaj kod strony kontrolnej 1 oraz kwotę PLN. Odpowiedz krótko. Nie używaj innych źródeł i nie odpowiadaj bez odczytania pliku.', pdf);
    assert.ok(business.documentReads > 0); assert.match(business.text, /POLIGON-1-8247/); assert.match(business.text.replace(/[\s\u00a0]/g, ''), /12345[,.]67/);
    report.business = { model: business.model, documentReads: business.documentReads, exactFixtureAnswer: true, events: business.events };
    const free = await chat('openrouter/patron-free-llm', 'Test techniczny. Odpowiedz wyłącznie ciągiem PATRON_FREE_OVERLAY_OK.');
    assert.match(free.text, /PATRON_FREE_OVERLAY_OK/); report.freeLlm = { model: free.model, exactMarker: true };
    const audit = await get('/api/audit/chain'); assert.equal(audit.report.verdict, 'ok'); assert.equal(audit.guardKnown, true); assert.equal(audit.pending, null);
    report.audit = { verdict: audit.report.verdict, guardKnown: audit.guardKnown, pending: false };
    console.log(JSON.stringify(report));
  } finally {
    for (const id of chats) assert.equal((await fetch(origin + '/chat/' + encodeURIComponent(id), { method: 'DELETE' })).status, 204);
    for (const id of documents) {
      const chunkIds = db.prepare('select id from doc_chunks where document_id=?').all(id).map(row => row.id);
      assert.equal((await fetch(origin + '/single-documents/' + encodeURIComponent(id), { method: 'DELETE' })).status, 204);
      assert.equal(db.prepare('select count(*) n from documents where id=?').get(id).n, 0);
      for (const chunk of chunkIds) assert.equal(db.prepare('select rowid from vec_chunks where rowid=?').get(BigInt(chunk)), undefined);
    }
    db.close(); console.log(JSON.stringify({ syntheticDocumentsRemoved: documents.size, syntheticChatsRemoved: chats.size }));
  }
})().catch(error => { console.error(error.message); process.exitCode = 1; });
