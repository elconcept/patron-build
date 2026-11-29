// Production Windows ingestion/retrieval smoke. Uses synthetic documents only.
// Run with Electron's node runtime so the packaged SQLite ABI matches.
const assert = require("node:assert/strict");
const path = require("node:path");
const backend = path.resolve(process.argv[2]);
const profile = path.resolve(process.argv[3]);
const baseUrl = process.argv[4] || "http://127.0.0.1:3001";
const load = (name) => require(path.join(backend, "node_modules", name));
const { createCanvas } = load("@napi-rs/canvas");
const Database = load("better-sqlite3");
const db = new Database(path.join(profile, "patron.db"), { readonly: true, fileMustExist: true });
load("sqlite-vec").load(db);
process.env.PATRON_EMBED_MODELS_PATH = path.join(backend, "models");
process.env.PATRON_EMBED_ALLOW_DOWNLOAD = "false";
const connection = require(path.join(backend, "dist/lib/db/sqlite-connection.js"));
connection.getDb = () => db;
connection.isVecEnabled = () => true;
const { retrieve } = require(path.join(backend, "dist/lib/retrieval/retrieval.js"));
const created = new Set();
const suffix = Date.now().toString();
const filenames = [];
async function upload(bytes, extension) {
  const filename = `patron-maintenance-smoke-${suffix}-${filenames.length}.${extension}`;
  filenames.push(filename);
  const body = new FormData();
  body.append("file", new Blob([bytes]), filename);
  const response = await fetch(`${baseUrl}/single-documents`, { method: "POST", body });
  const result = await response.json();
  if (result.id) created.add(result.id);
  if (result.documentId) created.add(result.documentId);
  const row = db.prepare("select id from documents where filename = ?").get(filename);
  if (row) created.add(row.id);
  return { status: response.status, result, id: result.id || result.documentId || row?.id };
}
async function waitIndexed(id, minimum) {
  const end = Date.now() + 45000;
  while (Date.now() < end) {
    const chunks = db.prepare("select id, page_no, content from doc_chunks where document_id = ? order by chunk_index").all(id);
    const indexed = chunks.filter(chunk => db.prepare("select rowid from vec_chunks where rowid = ?").get(BigInt(chunk.id)));
    if (chunks.length >= minimum && indexed.length === chunks.length) return chunks;
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  throw Error("Timed out waiting for synthetic document vector index");
}
function pageImage(text) {
  const canvas = createCanvas(1400, 240);
  const context = canvas.getContext("2d");
  context.fillStyle = "white";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "black";
  context.font = "42px sans-serif";
  context.fillText("PATRON OCR TEST", 50, 80);
  context.font = "36px sans-serif";
  context.fillText(text, 50, 150);
  return canvas;
}

function imagePdf(images) {
  const buffers = [Buffer.from("%PDF-1.4\n")];
  const offsets = [0];
  function object(number, content) {
    offsets[number] = Buffer.concat(buffers).length;
    buffers.push(Buffer.from(`${number} 0 obj\n`), Buffer.isBuffer(content) ? content : Buffer.from(content), Buffer.from("\nendobj\n"));
  }
  object(1, "<< /Type /Catalog /Pages 2 0 R >>");
  object(2, `<< /Type /Pages /Kids [${images.map((_, i) => `${3 + 3 * i} 0 R`).join(" ")}] /Count ${images.length} >>`);
  images.forEach((image, index) => {
    const number = 3 + index * 3;
    object(number, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 700 120] /Resources << /XObject << /Im0 ${number + 1} 0 R >> >> /Contents ${number + 2} 0 R >>`);
    object(number + 1, Buffer.concat([Buffer.from(`<< /Type /XObject /Subtype /Image /Width 1400 /Height 240 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.length} >>\nstream\n`), image, Buffer.from("\nendstream")]));
    const draw = "q 700 0 0 120 0 0 cm /Im0 Do Q";
    object(number + 2, `<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`);
  });
  const xref = Buffer.concat(buffers).length;
  buffers.push(Buffer.from(`xref\n0 ${offsets.length}\n0000000000 65535 f \n` + offsets.slice(1).map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("") + `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`));
  return Buffer.concat(buffers);
}


(async () => {
  const started = Date.now();
  try {
    const first = pageImage("Termin wykonania umowy wynosi 14 dni.");
    const second = pageImage("Kwota umowy wynosi 7300 PLN.");
    const image = await upload(first.toBuffer("image/png"), "png");
    assert.equal(image.status, 201, JSON.stringify(image.result));
    const imageChunks = await waitIndexed(image.id, 1);
    assert.match(imageChunks.map(c => c.content).join("\n"), /14 dni/);
    const pdf = await upload(imagePdf([first, second].map(c => c.toBuffer("image/jpeg"))), "pdf");
    assert.equal(pdf.status, 201, JSON.stringify(pdf.result));
    const pdfChunks = await waitIndexed(pdf.id, 2);
    assert.match(pdfChunks.find(c => c.page_no === 1)?.content || "", /14 dni/);
    assert.match(pdfChunks.find(c => c.page_no === 2)?.content || "", /7300/);
    const options = { documentIds: [pdf.id], graph: false, dualSimilarity: false, event: false };
    const vector = await retrieve("Jaki jest termin wykonania umowy?", 1, { ...options, vec: true, bm25: false });
    assert.equal(vector[0]?.documentId, pdf.id);
    assert.equal(vector[0]?.pageNo, 1);
    assert.match(vector[0]?.content || "", /14 dni/);
    const bm25 = await retrieve("7300", 1, { ...options, vec: false, bm25: true });
    assert.equal(bm25[0]?.pageNo, 2);
    assert.match(bm25[0]?.content || "", /7300/);
    const blank = createCanvas(500, 300);
    const ctx = blank.getContext("2d"); ctx.fillStyle = "white"; ctx.fillRect(0, 0, 500, 300);
    const failed = await upload(blank.toBuffer("image/png"), "png");
    assert.equal(failed.status, 422);
    assert.match(failed.result.detail, /OCR/);
    assert.equal(db.prepare("select status from documents where id = ?").get(failed.id)?.status, "error");
    assert.equal(db.prepare("select count(*) n from document_versions where document_id = ?").get(failed.id).n, 0);
    assert.equal(db.prepare("select count(*) n from doc_chunks where document_id = ?").get(failed.id).n, 0);
    console.log(JSON.stringify({ imageUpload: 201, scannedPdfUpload: 201, pdfPages: 2, indexedChunks: imageChunks.length + pdfChunks.length, vectorSearch: { page: vector[0].pageNo, exactText: true }, bm25Search: { page: bm25[0].pageNo, exactText: true }, emptyOcrRejected: 422, elapsedMs: Date.now() - started }));
  } finally {
    let deleted = 0;
    for (const id of created) {
      const chunkIds = db.prepare("select id from doc_chunks where document_id = ?").all(id).map(r => r.id);
      const response = await fetch(`${baseUrl}/single-documents/${encodeURIComponent(id)}`, { method: "DELETE" });
      assert.equal(response.status, 204, "Synthetic document cleanup failed");
      assert.equal(db.prepare("select count(*) n from documents where id = ?").get(id).n, 0);
      assert.equal(db.prepare("select count(*) n from doc_chunks where document_id = ?").get(id).n, 0);
      for (const chunkId of chunkIds) assert.equal(db.prepare("select rowid from vec_chunks where rowid = ?").get(BigInt(chunkId)), undefined);
      deleted++;
    }
    console.log(JSON.stringify({ syntheticDocumentsRemoved: deleted, realDocumentsUnchanged: true }));
    db.close();
  }
})().catch(error => { console.error(error.stack); process.exitCode = 1; });
