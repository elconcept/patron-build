#!/usr/bin/env node
// Web Docker packaging only. The upstream checkout and desktop defaults stay intact.
import fs from 'node:fs';
import path from 'node:path';

const root = process.argv[2];
if (!root) throw new Error('Usage: configure-web-origin.mjs <temporary-patron-checkout>');

const changes = [
  {
    file: 'frontend/src/lib/apiBase.ts',
    before: 'export const API_BASE =\n    process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:3001";',
    after: `// The web gateway serves the backend below /backend on the current origin.
// Keep absolute API URLs and preserve upstream defaults for SSR and desktop.
export const API_BASE =
    typeof window !== "undefined" &&
    process.env.NEXT_PUBLIC_PATRON_LOCAL_MODE !== "true" &&
    (window.location.protocol === "http:" || window.location.protocol === "https:")
        ? \`\${window.location.origin}/backend\`
        : process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:3001";`,
  },
  {
    file: 'frontend/src/lib/supabase.ts',
    before: 'const supabaseUrl =\n    process.env.NEXT_PUBLIC_SUPABASE_URL || "http://localhost:54321";',
    after: `// Supabase routes share the web gateway origin; the public key is unchanged.
const supabaseUrl =
    typeof window !== "undefined" &&
    process.env.NEXT_PUBLIC_PATRON_LOCAL_MODE !== "true" &&
    (window.location.protocol === "http:" || window.location.protocol === "https:")
        ? window.location.origin
        : process.env.NEXT_PUBLIC_SUPABASE_URL || "http://localhost:54321";`,
  },
];

// Validate every anchor before writing, so upstream drift cannot leave a partial patch.
const writes = changes.map(({ file, before, after }) => {
  const target = path.join(root, file);
  const original = fs.readFileSync(target, 'utf8');
  if (original.includes(after)) return null;
  if (original.split(before).length !== 2) {
    throw new Error(`Expected exactly one web URL anchor in ${file}; review upstream changes`);
  }
  return { target, content: original.replace(before, after) };
});
for (const write of writes) {
  if (write) fs.writeFileSync(write.target, write.content);
}
console.log('Configured web gateway origins in two frontend modules.');
