// Synthetic production chat + read_document smoke; removes its own fixtures.
const path = require("node:path");
const assert = require("node:assert/strict");
const backend = path.resolve(process.argv[2]);
const extension = process.argv[3] || "pdf";
assert.ok(["pdf", "png"].includes(extension));
const { createCanvas } = require(path.join(backend, "node_modules/@napi-rs/canvas"));
const origin = "http://127.0.0.1:3001";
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
 let documentId, chatId; const started = Date.now();
 try {
  const filename = `patron-maintenance-tool-smoke-${Date.now()}.${extension}`;
  const bytes = extension === "png"
    ? pageImage("Termin wykonania: 14 dni. Kwota umowy: 7300 PLN.").toBuffer("image/png")
    : imagePdf([pageImage("Termin wykonania umowy wynosi 14 dni."), pageImage("Kwota umowy wynosi 7300 PLN.")].map(c => c.toBuffer("image/jpeg")));
  const body = new FormData(); body.append("file", new Blob([bytes]), filename);
  const upload = await fetch(origin + "/single-documents", { method: "POST", body });
  const doc = await upload.json(); assert.equal(upload.status, 201); documentId = doc.id;
  const response = await fetch(origin + "/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ model: "gpt-6.2-astra", messages: [{ role: "user", content: "Test techniczny. Uzyj narzedzia read_document, aby odczytac zalaczony syntetyczny dokument, a potem podaj termin wykonania i kwote umowy. Nie stosuj search_corpus ani innych zrodel. Nie odpowiadaj bez odczytu dokumentu.", files: [{ filename, document_id: documentId }] }] }), signal: AbortSignal.timeout(120000) });
  const stream = await response.text();
  const events = stream.split("\n").filter(x => x.startsWith("data: ") && x.slice(6) !== "[DONE]").flatMap(x => { try { return [JSON.parse(x.slice(6))]; } catch { return []; } });
  chatId = events.find(x => x.type === "chat_id")?.chatId;
  const text = events.filter(x => x.type === "content_delta").map(x => x.text || "").join("");
  const errors = events.filter(x => x.type === "error").map(x => ({ message: x.message, code: x.code }));
  const docReads = events.filter(x => x.type === "doc_read").length;
  console.log(JSON.stringify({ extension, model: "gpt-6.2-astra", http: response.status, docReads, visibleText: text, eventTypes: [...new Set(events.map(x => x.type))], errors, elapsedMs: Date.now() - started }));
  assert.equal(response.status, 200); assert.equal(errors.length, 0); assert.ok(docReads > 0);
  assert.match(text, /14/); assert.match(text.replace(/\s/g, ""), /7300/);
 } finally {
  if (chatId) { const r = await fetch(origin + "/chat/" + chatId, { method: "DELETE" }); assert.equal(r.status, 204); }
  if (documentId) { const r = await fetch(origin + "/single-documents/" + documentId, { method: "DELETE" }); assert.equal(r.status, 204); }
  console.log(JSON.stringify({ syntheticChatRemoved: Boolean(chatId), syntheticDocumentRemoved: Boolean(documentId) }));
 }
})().catch(error => { console.error(error.message); process.exitCode = 1; });
