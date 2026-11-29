#!/usr/bin/env node
// Reuse upstream's existing Postgres timestamp transport handling for chain checks.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = process.argv[2];
if (!root) throw new Error('Usage: configure-audit-timestamps.mjs <temporary-patron-checkout>');
const recipe = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const file = path.join(root, 'backend/src/lib/audit-chain-verify.ts');
let source = fs.readFileSync(file, 'utf8');
const replace = (before, after) => {
  if (source.includes(after)) return;
  if (source.split(before).length !== 2) throw new Error('Expected one audit timestamp compatibility anchor');
  source = source.replace(before, after);
};
replace('import { GENESIS_HASH, computeAuditHash } from "./audit";',
  'import { GENESIS_HASH } from "./audit";\nimport { checkStoredRowHash, matchStoredRowHash } from "./audit-row-hash";');
replace(`        const recomputed = computeAuditHash({
            prev_hash: row.prev_hash,
            ts: row.ts,
            event_type: row.event_type,
            actor_user_id: row.actor_user_id,
            chat_id: row.chat_id,
            document_id: row.document_id,
            payload: row.payload,
        });
        if (recomputed !== row.hash) mismatched.push(row);`,
`        // Same policy as audit exports: an equivalent timestamptz representation
        // is accepted only when recomputing it matches the original stored hash.
        if (!checkStoredRowHash(row).ok) mismatched.push(row);`);
replace(`            const teraz = computeAuditHash({
                prev_hash: row.prev_hash,
                ts: row.ts,
                event_type: row.event_type,
                actor_user_id: row.actor_user_id,
                chat_id: row.chat_id,
                document_id: row.document_id,
                payload: row.payload,
            });
            if (d.hashAfter !== null && teraz !== d.hashAfter) {`,
`            if (d.hashAfter !== null && !matchStoredRowHash(row, d.hashAfter).ok) {`);
// The export module already imports legal-break helpers from the verifier.
// Move its unchanged row-hash helpers into a small shared module to avoid a cycle.
const packFile = path.join(root, 'backend/src/lib/audit-pack.ts');
const helperFile = path.join(root, 'backend/src/lib/audit-row-hash.ts');
let pack = fs.readFileSync(packFile, 'utf8');
let helper;
if (!pack.includes('from "./audit-row-hash"')) {
  const startMarker = '/** Wiersz audit_log z SUROWYM (niezamaskowanym) payloadem - tak jak w bazie. */';
  const endMarker = '// ---------------------------------------------------------------------------\n// Zerwanie z mocy prawa przy eksporcie';
  const start = pack.indexOf(startMarker), end = pack.indexOf(endMarker, start);
  if (start < 0 || end < 0 || pack.split(startMarker).length !== 2 || pack.split(endMarker).length !== 2) {
    throw new Error('Expected one existing Postgres row-hash helper block');
  }
  helper = 'import { computeAuditHash } from "./audit";\n\n' + pack.slice(start, end);
  pack = pack.slice(0, start) +
    'export { checkStoredRowHash, matchStoredRowHash } from "./audit-row-hash";\n' +
    'export type { StoredAuditRow, StoredRowHashCheck } from "./audit-row-hash";\n\n' + pack.slice(end);
  const importAnchor = 'import { computeAuditHash } from "./audit";';
  if (pack.split(importAnchor).length !== 2) throw new Error('Audit export imports changed');
  pack = pack.replace(importAnchor, importAnchor + '\nimport { checkStoredRowHash, matchStoredRowHash, type StoredAuditRow } from "./audit-row-hash";');
} else if (!fs.existsSync(helperFile)) {
  throw new Error('Existing audit timestamp patch is missing its shared helper');
}
helper ??= fs.readFileSync(helperFile, 'utf8');
const precisionAnchor = '    const chwila = Date.parse(row.ts);';
const precisionGuard = String.raw`    // Postgres retains microseconds; JavaScript Date truncates them. Only
    // normalize an explicit zoned timestamp when no nonzero precision is lost.
    const zoned = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.(\d+))?(?:Z|[+-]\d{2}:\d{2})$/.exec(row.ts);
    if (!zoned || /[1-9]/.test((zoned[1] ?? "").slice(3))) {
        return { ok: false, ts: row.ts, recomputed: surowy };
    }
    const chwila = Date.parse(row.ts);`;
if (!helper.includes(precisionGuard)) {
  if (helper.split(precisionAnchor).length !== 2) throw new Error('Expected one timestamp normalization anchor');
  helper = helper.replace(precisionAnchor, precisionGuard);
}
// All source anchors are checked before the first write.
fs.writeFileSync(helperFile, helper);
fs.writeFileSync(packFile, pack);
fs.writeFileSync(file, source);
fs.copyFileSync(path.join(recipe, 'patches/audit/audit-postgres-timestamps.test.ts'), path.join(root, 'backend/src/lib/audit-postgres-timestamps.test.ts'));
console.log('Configured audit chain checks for unchanged Postgres timestamp values; no history or hashes rewritten.');
