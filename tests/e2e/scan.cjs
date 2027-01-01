const { createCanvas } = require('@napi-rs/canvas');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const {extractPdfDocument, pdfPageTexts}=require('./dist/lib/chat/pdf');
const {rasterizePdfPages}=require('./dist/lib/convert/pdfRaster');
const {recognize}=require('./ocr.cjs');
// Single synthetic page. Neither the PDF metadata nor its content operators contain text.
const canvas=createCanvas(1654,2339);
const ctx=canvas.getContext('2d');
ctx.fillStyle='white';ctx.fillRect(0,0,1654,2339);ctx.fillStyle='black';ctx.font='52px "Liberation Sans"';
['PATRON 76983','Zestawienie należności najemcy','Najemca wpłaca za mieszkanie 4287 zł miesięcznie.','Opłatę należy uiścić do dziesiątego dnia miesiąca.'].forEach((line,index)=>ctx.fillText(line,100,200+index*140));
ctx.font='36px "Liberation Sans"';
ctx.fillText('Załącznik nr 1    •    Rozliczenie lokalu    •    Wzór próbny',100,910);
ctx.fillText('Kod kontrolny: ŚLĄSK–II/Ł',100,1010);
const raster=canvas.toBuffer('image/jpeg',96);
const content='q 595 0 0 842 0 0 cm /Scan Do Q';
const objects=[
'<< /Type /Catalog /Pages 2 0 R >>',
'<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Scan 4 0 R >> >> /Contents 5 0 R >>',
`<< /Type /XObject /Subtype /Image /Width 1654 /Height 2339 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${raster.length} >>\nstream\n${raster.toString('latin1')}\nendstream`,
`<< /Length ${content.length} >>\nstream\n${content}\nendstream`];
let body='%PDF-1.4\n', xref='xref\n0 6\n0000000000 65535 f \n';
objects.forEach((stringItem,index)=>{xref+=String(body.length).padStart(10,'0')+' 00000 n \n';body+=(index+1)+' 0 obj\n'+stringItem+'\nendobj\n'});
const buffer=Buffer.from(body+xref+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+body.length+'\n%%EOF\n','latin1');
const hash = text => createHash('sha256').update(text.replace(/\s+/gu,' ').trim()).digest('hex');

async function fixture(requestedEngine) {
  const targetEngine = requestedEngine || process.argv[2]?.replace(/^--engine=/, '') || (process.env.AZURE_DOCUMENT_KEY ? 'all' : 'tesseract');
  const bytes = Uint8Array.from(buffer).buffer;
  const raw = await extractPdfDocument(bytes.slice(0));
  assert.equal(raw.pageCount, 1);
  assert.ok(pdfPageTexts(raw).every(text => !text.trim()));
  const temporaryDirectory = fs.mkdtempSync('/tmp/scan-check-');
  try {
    for await (const page of rasterizePdfPages(bytes)) {
      const file = temporaryDirectory + '/page.png';
      fs.writeFileSync(file, page.png, {mode: 0o600});
      if (targetEngine === 'fallback') {
        const fallback = await recognize(file, {
          env: {
            AZURE_DOCUMENT_ENDPOINT: 'https://unreachable-ci-test.cognitiveservices.azure.com',
            AZURE_DOCUMENT_KEY: '0123456789abcdef0123456789abcdef',
          },
        });
        assert.equal(fallback.engine, 'tesseract', 'Expected fallback to local tesseract when Azure is unreachable');
        assert.ok(fallback.text.includes('76983') && fallback.text.includes('4287'), 'Missing expected text after Azure fallback');
        const localHash = hash(fallback.text);
        const result = {
          engine: 'tesseract',
          textHash: localHash,
          local: localHash,
          fallbackFrom: 'azure-unreachable',
        };
        console.log(JSON.stringify(result));
        return result;
      }
      if (targetEngine === 'tesseract') {
        const local = await recognize(file, {env: {}});
        assert.equal(local.engine, 'tesseract', 'Tesseract OCR engine expected');
        assert.ok(local.text.includes('76983') && local.text.includes('4287'), 'Missing expected text in Tesseract OCR');
        const localHash = hash(local.text);
        const result = {
          pdf: buffer.toString('base64'),
          engine: 'tesseract',
          textHash: localHash,
          local: localHash,
        };
        console.log(JSON.stringify(result));
        return result;
      }
      if (targetEngine === 'azure') {
        const azure = await recognize(file);
        assert.equal(azure.engine, 'azure', 'Azure OCR must be used directly, not fallback');
        assert.ok(azure.text.includes('76983') && azure.text.includes('4287'), 'Missing expected text in Azure OCR');
        const azureHash = hash(azure.text);
        let localHash = null;
        let local;
        try {
          local = await recognize(file, {env: {}});
        } catch {}
        if (local && local.engine === 'tesseract') {
          localHash = hash(local.text);
          assert.ok(azureHash !== localHash, 'Indistinguishable reference results');
        }
        const result = {
          pdf: buffer.toString('base64'),
          engine: 'azure',
          textHash: azureHash,
          azure: azureHash,
          local: localHash,
        };
        console.log(JSON.stringify(result));
        return result;
      }
      const azure = await recognize(file);
      assert.equal(azure.engine, 'azure', 'Azure OCR must be used directly, not fallback');
      const local = await recognize(file, {env: {}});
      assert.equal(local.engine, 'tesseract', 'Tesseract OCR engine expected');
      for (const {text} of [azure, local]) {
        assert.ok(text.includes('76983') && text.includes('4287'));
      }
      assert.ok(hash(azure.text) !== hash(local.text), 'Indistinguishable reference results');
      const result = {
        pdf: buffer.toString('base64'),
        azure: hash(azure.text),
        local: hash(local.text),
        engine: 'azure',
        textHash: hash(azure.text),
      };
      console.log(JSON.stringify(result));
      return result;
    }
    throw new Error('Empty scan');
  } finally {
    fs.rmSync(temporaryDirectory, {recursive: true, force: true});
  }
}

if (require.main === module || process.argv[1] === '-' || (process.argv[1] && process.argv[1].endsWith('scan.cjs'))) {
  fixture().catch(error => {
    console.error('Scan reference failed', error.name, error.message, error.stack?.match(/\[stdin\]:(\d+)/)?.[1]);
    process.exitCode = 1;
  });
}

module.exports = { buffer, fixture, hash };
