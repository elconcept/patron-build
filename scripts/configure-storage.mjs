#!/usr/bin/env node
// Self-hosted MinIO: private network I/O, separately signed browser endpoint.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = process.argv[2];
if (!root) throw new Error('Usage: configure-storage.mjs <temporary-patron-checkout>');
const recipe = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const file = path.join(root, 'backend/src/lib/storage.ts');
let source = fs.readFileSync(file, 'utf8');
const replace = (before, after) => {
  if (source.includes(after)) return;
  if (source.split(before).length !== 2) throw new Error('Expected one storage endpoint patch anchor');
  source = source.replace(before, after);
};
replace('let cachedClient: S3Client | undefined;\n\nfunction getClient(): S3Client {\n  if (!cachedClient) {\n    cachedClient = new S3Client({',
  'const cachedClients = new Map<string, S3Client>();\n\nfunction getClient(endpoint = process.env.R2_ENDPOINT_URL!): S3Client {\n  let client = cachedClients.get(endpoint);\n  if (!client) {\n    client = new S3Client({');
replace('      endpoint: process.env.R2_ENDPOINT_URL!,', '      endpoint,');
replace('    });\n  }\n  return cachedClient;\n}', '    });\n    cachedClients.set(endpoint, client);\n  }\n  return client;\n}');
replace('  if (!r2Configured) return null;\n  try {\n    const client = getClient();\n    // Override the response Content-Disposition',
  '  if (!r2Configured) return null;\n  try {\n    // Signing binds the public Host header; uploads/downloads keep the private endpoint.\n    const client = getClient(process.env.R2_PUBLIC_ENDPOINT_URL?.trim() || process.env.R2_ENDPOINT_URL!);\n    // Override the response Content-Disposition');
replace(' *      R2_BUCKET_NAME (default "patron").',
  ' *      R2_BUCKET_NAME (default "patron").\n *      R2_PUBLIC_ENDPOINT_URL (optional): browser endpoint used only for signing.');
fs.writeFileSync(file, source);
fs.copyFileSync(path.join(recipe, 'patches/storage/storage-endpoints.test.ts'), path.join(root, 'backend/src/lib/storage-endpoints.test.ts'));
console.log('Configured separate internal S3 I/O and optional public signed downloads.');
