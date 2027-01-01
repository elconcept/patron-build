import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

/**
 * Upload a PDF document through the Patron project UI.
 *
 * @param {object} params
 * @param {import('playwright-core').Page} params.page
 * @param {string} params.origin
 * @param {{ id: string, name: string, number: string }} params.item
 * @param {Buffer} params.pdf
 * @param {(slug: string) => Promise<void>} params.shot
 * @returns {Promise<object>} Document record from successful upload
 */
export async function uploadPdf({ page, origin, item, pdf, shot }) {
  const projectUrl = `${origin}/projects/${item.id}`;
  if (!page.url().includes(`/projects/${item.id}`)) {
    await page.goto(projectUrl);
  }

  let fileInput = page.locator('input[type="file"]').first();
  if (!(await fileInput.count())) {
    const addDocsBtn = page.getByRole('button', { name: /^(Dodaj dokumenty|Add Documents)$/ });
    const dropzone = page.getByText('Drop PDF or DOCX files here');
    await Promise.race([
      addDocsBtn.waitFor({ state: 'visible' }).catch(() => {}),
      dropzone.waitFor({ state: 'visible' }).catch(() => {}),
    ]);

    if (await addDocsBtn.isVisible()) {
      await addDocsBtn.click();
    } else if (await dropzone.isVisible()) {
      await dropzone.click();
    } else {
      await page.locator('button:has-text("Dodaj dokumenty"), button:has-text("Add Documents")').first().click();
    }
  }

  await fileInput.waitFor({ state: 'attached' });

  const filename = 'test.pdf';
  const uploadResponsePromise = page.waitForResponse(
    (r) => r.url().includes(`/projects/${item.id}/documents`) && r.request().method() === 'POST',
  );

  await fileInput.setInputFiles({
    name: filename,
    mimeType: 'application/pdf',
    buffer: pdf,
  });

  const uploadResponse = await uploadResponsePromise;
  assert.ok(uploadResponse.ok(), `Upload failed with HTTP ${uploadResponse.status()}`);
  const doc = await uploadResponse.json();
  assert.ok(doc && typeof doc === 'object', 'Upload response must be an object');
  assert.ok(doc.id, 'Uploaded document record must have an id');

  const confirmBtn = page.getByRole('button', { name: 'Confirm', exact: true });
  await confirmBtn.waitFor({ state: 'visible' });
  await page.waitForFunction(
    (btn) => !btn.disabled,
    await confirmBtn.elementHandle(),
  );
  await confirmBtn.click();
  await confirmBtn.waitFor({ state: 'detached' });

  const docRow = page.locator('.group').filter({ hasText: doc.filename || filename }).first();
  await docRow.waitFor({ state: 'visible' });

  await shot('upload');

  await page.getByText(doc.filename || filename, { exact: true }).first().click();
  const previewModal = page.locator('.fixed.inset-0').filter({ hasText: doc.filename || filename }).first();
  await previewModal.waitFor({ state: 'visible' });
  await page.waitForTimeout(2500);

  await shot('preview');

  const closeBtn = previewModal.locator('button:has(svg.lucide-x)').first();
  if (await closeBtn.isVisible()) {
    await closeBtn.click();
  } else {
    await page.keyboard.press('Escape');
  }
  await previewModal.waitFor({ state: 'detached' });

  return doc;
}

/**
 * Click "Pobierz" in the UI, capture the real browser download from MinIO/storage,
 * and verify the downloaded bytes match the original PDF buffer.
 *
 * @param {object} params
 * @param {import('playwright-core').Page} params.page
 * @param {string} params.origin
 * @param {{ id: string, name: string, number: string }} params.item
 * @param {{ id: string, filename?: string }} params.document
 * @param {Buffer} params.pdf
 * @param {(slug: string) => Promise<void>} params.shot
 */
export async function checkDownload({ page, origin, item, document, pdf, shot }) {
  const projectUrl = `${origin}/projects/${item.id}`;
  if (!page.url().includes(`/projects/${item.id}`)) {
    await page.goto(projectUrl);
  }

  const filename = document.filename || 'test.pdf';
  const row = page.locator('.group').filter({ hasText: filename }).first();
  await row.waitFor({ state: 'visible' });

  await shot('before-download');

  const menuBtn = row.locator('button:has(span.tracking-widest), button:has-text("···")').first();
  await menuBtn.waitFor({ state: 'visible' });
  await menuBtn.click();

  const downloadBtn = page
    .locator('.z-\\[120\\] button, button')
    .filter({ hasText: /^(Pobierz|Download)$/i })
    .first();
  await downloadBtn.waitFor({ state: 'visible' });

  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 30000 }),
    downloadBtn.click(),
  ]);

  let downloadedBuffer;
  const stream = await download.createReadStream();
  if (stream) {
    const chunks = [];
    for await (const chunk of stream) {
      chunks.push(chunk);
    }
    downloadedBuffer = Buffer.concat(chunks);
  } else {
    const downloadPath = await download.path();
    assert.ok(downloadPath, 'Download path missing');
    downloadedBuffer = readFileSync(downloadPath);
  }

  assert.ok(downloadedBuffer && downloadedBuffer.length > 0, 'Downloaded file must not be empty');
  assert.equal(
    downloadedBuffer.length,
    pdf.length,
    `Downloaded byte size (${downloadedBuffer.length}) does not match original PDF (${pdf.length})`,
  );
  assert.equal(
    Buffer.compare(downloadedBuffer, pdf),
    0,
    'Downloaded file bytes do not match original PDF',
  );

  await shot('after-download');

  return { downloadedBuffer, size: downloadedBuffer.length };
}

/**
 * Remove the test PDF document through the UI and verify its absence
 * both in the UI and via GET /projects/:id/documents API.
 *
 * @param {object} params
 * @param {import('playwright-core').Page} params.page
 * @param {string} params.origin
 * @param {{ id: string, name: string, number: string }} params.item
 * @param {{ id: string, filename?: string }} params.document
 * @param {(slug: string) => Promise<void>} params.shot
 * @param {(path: string, code?: number, body?: unknown) => Promise<Response>} params.api
 */
export async function removePdf({ page, origin, item, document, shot, api }) {
  const projectUrl = `${origin}/projects/${item.id}`;
  if (!page.url().includes(`/projects/${item.id}`)) {
    await page.goto(projectUrl);
  }

  const filename = document.filename || 'test.pdf';
  const row = page.locator('.group').filter({ hasText: filename }).first();
  await row.waitFor({ state: 'visible' });

  const menuBtn = row.locator('button:has(span.tracking-widest), button:has-text("···")').first();
  await menuBtn.waitFor({ state: 'visible' });
  await menuBtn.click();

  const deleteBtn = page
    .locator('.z-\\[120\\] button, button')
    .filter({ hasText: /^(Usuń|Delete)$/i })
    .first();
  await deleteBtn.waitFor({ state: 'visible' });

  const deleteResponsePromise = page.waitForResponse(
    (r) => r.url().includes(`/single-documents/${document.id}`) && r.request().method() === 'DELETE',
  );

  await deleteBtn.click();

  const deleteResponse = await deleteResponsePromise;
  assert.ok(deleteResponse.ok(), `Delete request returned HTTP ${deleteResponse.status()}`);

  await page.getByText(filename, { exact: true }).waitFor({ state: 'detached' });
  const remaining = await page.locator('.group').filter({ hasText: filename }).count();
  assert.equal(remaining, 0, 'Deleted document is still visible in UI');

  await shot('after-remove');

  const res = await api(`/projects/${item.id}/documents`);
  const docs = await res.json();
  assert.ok(Array.isArray(docs), 'Expected array from GET /projects/:id/documents');
  const found = docs.find((d) => d.id === document.id || d.filename === filename);
  assert.equal(
    found,
    undefined,
    `Deleted document ${document.id} still returned by GET /projects/:id/documents`,
  );
}
