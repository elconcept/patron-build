#!/usr/bin/env node
// Docker web compatibility: reuse Supabase JWT auth on every governance surface.
// The desktop local-token contract and backend authorization remain unchanged.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = process.argv[2];
if (!root) throw new Error('Usage: configure-web-auth.mjs <temporary-patron-checkout>');
const recipe = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const writes = new Map();
const read = file => writes.get(file) ?? fs.readFileSync(path.join(root, file), 'utf8');
const replace = (file, before, after) => {
  const text = read(file);
  if (text.includes(after)) return;
  if (text.split(before).length !== 2) throw new Error(`Expected one auth patch anchor in ${file}`);
  writes.set(file, text.replace(before, after));
};

const surfaces = new Map([
  ['hooks/useEgressConfig.ts', 1], ['hooks/useMcpSecurityStatus.ts', 1],
  ['hooks/usePackUpdates.ts', 1], ['hooks/useAuditLog.ts', 1],
  ['components/audit-chain-panel.tsx', 2], ['components/audit-export-button.tsx', 2],
  ['components/merkle-verify-button.tsx', 1], ['app/components/assistant/DeliverableBundleButton.tsx', 1],
]);
for (const [relative, expected] of surfaces) {
  const file = `frontend/src/${relative}`;
  const source = read(file);
  if (source.includes('import { authenticatedFetch }')) {
    if ([...source.matchAll(/\bauthenticatedFetch\s*\(/g)].length !== expected || /\bfetch\s*\(/.test(source)) {
      throw new Error(`Incomplete existing auth patch in ${file}`);
    }
    continue;
  }
  if ([...source.matchAll(/\bfetch\s*\(/g)].length !== expected) throw new Error(`Governance fetch count changed in ${file}`);
  const anchor = 'import { apiUrl } from "@/lib/apiBase";';
  if (source.split(anchor).length !== 2) throw new Error(`Missing API origin import in ${file}`);
  writes.set(file, source.replace(anchor, `${anchor}\nimport { authenticatedFetch } from "@/lib/authenticatedFetch";`)
    .replace(/\bfetch\s*\(/g, 'authenticatedFetch('));
}

// Keep one session-token reader for the API client and governance callers.
const apiFile = 'frontend/src/app/lib/patronApi.ts';
replace(apiFile,
  'import { supabase } from "@/lib/supabase";\nimport { IS_LOCAL_MODE, LOCAL_TOKEN } from "@/lib/localMode";',
  'import { getAuthHeader } from "@/lib/authenticatedFetch";');
const oldHelper = `async function getAuthHeader(): Promise<Record<string, string>> {
    // Tryb local (single-user desktop): statyczny token, backend sqlite bypassuje.
    if (IS_LOCAL_MODE) return { Authorization: \`Bearer \${LOCAL_TOKEN}\` };
    const {
        data: { session },
    } = await supabase.auth.getSession();
    if (!session?.access_token) return {};
    return { Authorization: \`Bearer \${session.access_token}\` };
}

`;
if (read(apiFile).includes(oldHelper)) writes.set(apiFile, read(apiFile).replace(oldHelper, ''));
else if (/async function getAuthHeader/.test(read(apiFile))) throw new Error('API session helper changed upstream');

// These document views still duplicated the compile-time origin. A LAN browser
// must use the same /backend gateway as the rest of the app.
const inlineOrigins = new Map([
  ['app/hooks/useFetchDocxBytes.ts', 1], ['app/hooks/useDocumentVersions.ts', 1],
  ['app/hooks/useFetchSingleDoc.ts', 1], ['app/components/shared/DocxView.tsx', 1],
  ['app/components/shared/DocPanel.tsx', 2], ['app/components/assistant/AssistantMessage.tsx', 3],
  ['app/components/assistant/EditCard.tsx', 1],
]);
for (const [relative, expected] of inlineOrigins) {
  const file = `frontend/src/${relative}`;
  const source = read(file);
  const re = /process\.env\.NEXT_PUBLIC_API_BASE_URL\s*\?\?\s*"http:\/\/localhost:3001"/g;
  if (source.includes('import { API_BASE as GATEWAY_API_BASE }')) {
    if (re.test(source)) throw new Error(`Incomplete existing origin patch in ${file}`);
    continue;
  }
  if ([...source.matchAll(re)].length !== expected) throw new Error(`Inline API origin count changed in ${file}`);
  const anchor = 'import { supabase } from "@/lib/supabase";';
  if (source.split(anchor).length !== 2) throw new Error(`Missing document auth import in ${file}`);
  writes.set(file, source.replace(anchor, `${anchor}\nimport { API_BASE as GATEWAY_API_BASE } from "@/lib/apiBase";`)
    .replace(re, 'GATEWAY_API_BASE'));
}

// A failed refresh must not leave a previously successful MCP status visible.
replace('frontend/src/hooks/useMcpSecurityStatus.ts',
  'if (!res.ok) {\n                    setVisible(false);\n                    setError(`HTTP ${res.status}`);',
  'if (!res.ok) {\n                    setVisible(false);\n                    setStatus(null);\n                    setError(`HTTP ${res.status}`);');
replace('frontend/src/hooks/useMcpSecurityStatus.ts',
  'if (cancelled) return;\n                setVisible(false);\n                setError(err instanceof Error',
  'if (cancelled) return;\n                setVisible(false);\n                setStatus(null);\n                setError(err instanceof Error');

writes.set('frontend/src/lib/authenticatedFetch.ts', fs.readFileSync(path.join(recipe, 'patches/web-auth/authenticatedFetch.ts'), 'utf8'));
const integrationTest = path.join(recipe, 'patches/web-auth/web-governance-auth.test.tsx');
if (fs.existsSync(integrationTest)) writes.set('frontend/src/components/web-governance-auth.test.tsx', fs.readFileSync(integrationTest, 'utf8'));

// Fail on drift before changing any target, so repeated builds are deterministic.
for (const [file, source] of writes) {
  const target = path.join(root, file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, source);
}
console.log('Configured JWT auth for ten governance requests and shared document API origins.');
