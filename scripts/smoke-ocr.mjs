// Real, local OCR smoke using only synthetic raster pages. No application DB.
import assert from "node:assert/strict";
import path from "node:path";
import { createRequire } from "node:module";

const backend = path.resolve(process.argv[2] || "backend");
const require = createRequire(path.join(backend, "package.json"));
const { createCanvas } = require("@napi-rs/canvas");
const { runOcr } = require(path.join(backend, "dist/lib/convert/ocrRunner.js"));
process.env.PATRON_OCR_CMD ||= "tesseract {input} stdout -l eng";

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

const first = pageImage("Termin wykonania umowy wynosi 14 dni.");
const second = pageImage("Kwota umowy wynosi 7300 PLN.");
const started = Date.now();
const imageText = await runOcr(first.toBuffer("image/png"), "image", "diagnostic.png");
assert.match(imageText, /14 dni/);
const pdf = imagePdf([first, second].map((canvas) => canvas.toBuffer("image/jpeg")));
const pdfText = await runOcr(pdf, "pdf", "diagnostic.pdf");
assert.match(pdfText, /\[Page 1\][\s\S]*14 dni[\s\S]*\[Page 2\][\s\S]*7300/);
console.log(JSON.stringify({ image: true, scannedPdf: true, pageMarkers: 2, elapsedMs: Date.now() - started }));
