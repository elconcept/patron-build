#!/usr/bin/env node
// Retrieval remains SQLite-backed when document metadata lives in Supabase.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = process.argv[2];
if (!root) throw new Error('Usage: configure-server-retrieval.mjs <temporary-patron-checkout>');
const recipe = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const writes = new Map();
const read = file => writes.get(file) ?? fs.readFileSync(path.join(root, file), 'utf8');
const replace = (file, before, after) => {
  const source = read(file);
  if (source.includes(after)) return;
  if (source.split(before).length !== 2) throw new Error(`Expected one server retrieval anchor in ${file}`);
  writes.set(file, source.replace(before, after));
};

replace('backend/src/routes/documents.ts',
  'import { createServerSupabase, isSqliteBackend } from "../lib/supabase";',
  'import { createServerSupabase } from "../lib/supabase";');
replace('backend/src/routes/documents.ts',
  'import { clearDocumentIndex } from "../lib/retrieval/indexer";',
  'import { discardDocumentIndex } from "../lib/retrieval/indexer";');
replace('backend/src/routes/documents.ts',
  '  // Tylko tryb sqlite (tam zyje warstwa retrievalu); pamiec "brain" jest\n  // per-sprawa, nie per-dokument, wiec nie ruszamy jej przy kasowaniu jednego.\n  if (isSqliteBackend()) clearDocumentIndex(documentId);',
  '  // Retrieval uses this local index in both SQLite and Supabase metadata modes.\n  // Discard also cancels queued/active jobs so deletion cannot resurrect content.\n  discardDocumentIndex(documentId);');

replace('backend/src/lib/rodo/forget.ts',
  'import { clearDocumentIndex } from "../retrieval/indexer";',
  'import { discardDocumentIndex } from "../retrieval/indexer";');

replace('backend/src/lib/rodo/forget.ts',
`  // 6. RAG-index per dokument (chunks/vec/FTS + extracted_entities + citation_graph).
  if (isSqliteBackend()) {
    for (const id of removableIds) {
      try {
        clearDocumentIndex(id);
      } catch (e) {
        throw new ForgetAbort("rag", errorCode(e));
      }
      report.ragCleared++;
    }
  }`,
`  // 6. The local RAG index is populated in both metadata backend modes.
  for (const id of removableIds) {
    try {
      discardDocumentIndex(id);
    } catch (e) {
      throw new ForgetAbort("rag", errorCode(e));
    }
    report.ragCleared++;
  }`);

replace('backend/src/lib/retrieval/indexer.ts',
  '/** Usuwa wszystkie artefakty indeksu dla dokumentu (re-index idempotentny). */',
`// A deleted UUID is never reused by ingest. Keep its tombstone for this process:
// queued jobs and callbacks may start after deletion, while no job survives restart.
const discardedDocuments = new Set<string>();

/** Permanently remove a document and prevent pending jobs from restoring it. */
export function discardDocumentIndex(docId: string): void {
  discardedDocuments.add(docId);
  clearDocumentIndex(docId);
}

function discardedResult(docId: string, start: number): IndexResult {
  return { docId, chunks: 0, embedded: 0, entities: 0, edges: 0, events: 0,
    durationMs: Date.now() - start };
}

/** Usuwa wszystkie artefakty indeksu dla dokumentu (re-index idempotentny). */`);
replace('backend/src/lib/retrieval/indexer.ts',
  '  const start = Date.now();\n  const db = getDb();\n  clearDocumentIndex(docId);',
  '  const start = Date.now();\n  if (discardedDocuments.has(docId)) return discardedResult(docId, start);\n  const db = getDb();\n  clearDocumentIndex(docId);');
replace('backend/src/lib/retrieval/indexer.ts',
  '  // ADR-0124 (Route B): surowy span kazdego chunka w tekscie zrodlowym',
  '  // Deletion can run while embedding awaits. No writes may follow its tombstone.\n  if (discardedDocuments.has(docId)) return discardedResult(docId, start);\n\n  // ADR-0124 (Route B): surowy span kazdego chunka w tekscie zrodlowym');

replace('backend/src/routes/health.ts',
  'import { createServerSupabase, isSqliteBackend } from "../lib/supabase";',
  'import { createServerSupabase } from "../lib/supabase";');
replace('backend/src/routes/health.ts',
  '/** Odczyt metadanej retrievalu (model/wymiar embeddera). null poza sqlite/bledzie. */\nfunction readRetrievalMeta(key: string): string | null {\n  if (!isSqliteBackend()) return null;',
  '/** Retrieval metadata lives locally in both document metadata backend modes. */\nfunction readRetrievalMeta(key: string): string | null {');
replace('backend/src/routes/health.ts',
  '  const credits = openrouterConfigured ? await getOpenRouterCredits() : null;\n\n  res.json(',
  '  const credits = openrouterConfigured ? await getOpenRouterCredits() : null;\n\n  // Initialize the configured local index before reading its vector capability.\n  const embedderModel = readRetrievalMeta("embed_model");\n  const embedderDim = readRetrievalMeta("embed_dim");\n\n  res.json(');
replace('backend/src/routes/health.ts',
  '      embedderModel: readRetrievalMeta("embed_model"),\n      embedderDim: readRetrievalMeta("embed_dim"),',
  '      embedderModel,\n      embedderDim,');

for (const [file, source] of writes) fs.writeFileSync(path.join(root, file), source);
fs.copyFileSync(path.join(recipe, 'patches/server-retrieval/server-retrieval.test.ts'), path.join(root, 'backend/src/routes/server-retrieval.test.ts'));
console.log('Configured server retrieval status and document/case index cleanup.');
