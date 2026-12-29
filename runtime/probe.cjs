// Feed to "node -" in an isolated backend container. No project data or network.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const work = mkdtempSync(join(tmpdir(), 'patron-probe-'));
process.env.PATRON_DB_PATH = join(work, 'index.db');
process.env.PATRON_EMBED_ALLOW_DOWNLOAD = 'false';
const app = name => require('/app/dist/lib/' + name);
const { EMBED_MODEL, embedOne } = app('retrieval/embeddings');
const { getDb, isVecEnabled } = app('db/sqlite-connection');
const { indexDocument } = app('retrieval/indexer');
const { retrieve } = app('retrieval/retrieval');
const { isOcrConfigured, runOcr } = app('convert/ocrRunner');

async function probe() {
  assert.equal(process.env.PATRON_DB_BACKEND, 'supabase');
  // The offline engine check has no PostgREST. The server path is exercised
  // separately in tests/image/server-index.cjs against a fresh database.
  process.env.PATRON_DB_BACKEND = 'sqlite';
  const db = getDb();
  const status = {
    index: 'offline-sqlite', model: EMBED_MODEL, sqliteVec: isVecEnabled(), dimensions: 0, ocr: isOcrConfigured(),
    tesseract: spawnSync('tesseract', ['--version']).status === 0,
    raster: false, recognized: false, chunks: 0, vectors: 0, semanticHit: false,
  };
  const id = randomUUID();
  const sample = 'Najemca wnosi comiesięczną opłatę za mieszkanie. Numer 76983.';
  const query = 'Kto uiszcza czynsz za lokal?';
  const { createCanvas } = require('/app/node_modules/@napi-rs/canvas');
  const canvas = createCanvas(960, 160);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, 960, 160);
  ctx.fillStyle = 'black';
  ctx.font = '58px "Liberation Sans"';
  ctx.fillText('PATRON 76983', 60, 105);
  const image = canvas.toBuffer('image/png');
  status.raster = image.length > 1000;
  if (status.ocr) status.recognized = (await runOcr(image, 'image', 'probe.png')).includes('76983');
  try {
    const vec = await embedOne(query, 'query');
    assert.ok(vec.every(Number.isFinite) && Math.abs(Math.hypot(...vec) - 1) < 0.001);
    status.dimensions = vec.length;
  } catch (error) {
    if (!/file was not found locally/.test(error.message)) throw error;
  }
  const first = await indexDocument(id, sample);
  status.chunks = first.chunks;
  status.vectors = db.prepare('select count(*) as n from vec_chunks').get().n;
  assert.equal(status.vectors, first.embedded);
  if (status.vectors) {
    const other = randomUUID();
    await indexDocument(other, 'W laboratorium odnotowano wzrost temperatury wody.');
    const options = { bm25: false, graph: false, dualSimilarity: false, event: false };
    const [hit] = await retrieve(query, 1, { ...options, documentIds: [other, id] });
    status.semanticHit = hit?.documentId === id;
    assert.deepEqual(await retrieve(query, 1, { ...options, documentIds: [] }), []);
  }
  console.log(JSON.stringify(status));
  if (process.argv.includes('--require-ready')) {
    assert.ok(status.ocr && status.recognized && status.raster && status.tesseract);
  }
  if (process.argv.includes('--require-ready') || process.argv.includes('--require-embed')) {
    assert.ok(status.dimensions === 384 && status.vectors > 0 && status.semanticHit);
  }
  db.close();
}
probe().finally(() => rmSync(work, { recursive: true, force: true }));
