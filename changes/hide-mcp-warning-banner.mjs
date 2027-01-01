// Build-time frontend tweak (HIDE-MCP-WARNING-BANNER).
// Surgically unmounts only the top red <McpSecurityBanner /> in (pages)/layout.tsx.
// Does NOT modify MCP Security Gateway enforcement, audit trail, /admin/audit,
// or the bottom PerimeterBar ("BRAMKA MCP aktywna").
// Easily reversible: remove this script and its invocation in patron.yml / guard.mjs.
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const TARGET_FILE = 'frontend/src/app/(pages)/layout.tsx';
const IMPORT_LINE = 'import { McpSecurityBanner } from "@/components/mcp-security-banner";\n';
const JSX_LINE = '                            <McpSecurityBanner />\n';
const MARKER_LINE = '                            {/* HIDE-MCP-WARNING-BANNER: hidden at build time */}\n';

export function hideMcpWarningBanner(root, { strict = false } = {}) {
  const full = join(resolve(root), TARGET_FILE);
  let text = readFileSync(full, 'utf8');

  if (!text.includes(JSX_LINE)) {
    if (!strict && text.includes(MARKER_LINE)) return { applied: 0, skipped: 1 };
    if (!strict && !text.includes('McpSecurityBanner')) return { applied: 0, skipped: 1 };
    throw new Error(`[hide-mcp-warning-banner] <McpSecurityBanner /> anchor not found in ${TARGET_FILE}`);
  }
  if (!text.includes(IMPORT_LINE)) {
    throw new Error(`[hide-mcp-warning-banner] McpSecurityBanner import not found in ${TARGET_FILE}`);
  }

  text = text.replace(IMPORT_LINE, '');
  text = text.replace(JSX_LINE, MARKER_LINE);
  writeFileSync(full, text);
  return { applied: 1, skipped: 0 };
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname)) {
  const target = process.argv[2];
  const strict = process.argv.includes('--strict');
  if (!target) {
    console.error('Usage: node changes/hide-mcp-warning-banner.mjs <patron-dir> [--strict]');
    process.exit(1);
  }
  const { applied, skipped } = hideMcpWarningBanner(target, { strict });
  console.log(`[hide-mcp-warning-banner] applied ${applied}, skipped ${skipped}.`);
}
