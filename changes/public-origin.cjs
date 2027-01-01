// Next.js inlines the public origin, CSP, and Supabase publishable key at build time.
// Materialize only the reserved placeholders in the container's writable layer before Next starts.
const fs = require('node:fs');
const path = require('node:path');

const originMarker = 'https://patron-origin.invalid';
const keyMarker = 'sb_publishable_patron_origin_placeholder';

function publicOrigin(raw) {
  let url;
  try { url = new URL(raw); } catch {}
  if (!url || !['https:', 'http:'].includes(url.protocol) || url.origin !== raw || raw === originMarker) {
    throw Error('PATRON_PUBLIC_URL must be an HTTP(S) origin without a path or trailing slash');
  }
  return url.origin;
}

function publishableKey(raw) {
  if (typeof raw !== 'string' || !raw || raw === keyMarker) {
    throw Error('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY must be a valid Supabase publishable key or anon JWT');
  }
  if (/^sb_publishable_[A-Za-z0-9_-]{16,}$/.test(raw)) return raw;
  const parts = raw.split('.');
  if (parts.length === 3 && parts.every(p => /^[A-Za-z0-9_-]+$/.test(p))) {
    try {
      const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
      if (payload && typeof payload === 'object' && payload.role === 'anon') return raw;
    } catch {}
  }
  throw Error('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY must be a valid Supabase publishable key or anon JWT');
}

function configure(root, rawOrigin, rawKey) {
  const origin = rawOrigin !== undefined ? publicOrigin(rawOrigin) : null;
  const key = rawKey !== undefined ? publishableKey(rawKey) : null;
  for (const entry of fs.readdirSync(root, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !/\.(?:js|json|html|rsc|txt)$/.test(entry.name)) continue;
    const file = path.join(entry.parentPath, entry.name);
    const data = fs.readFileSync(file);
    const hasOrigin = origin && data.includes(originMarker);
    const hasKey = key && data.includes(keyMarker);
    if (!hasOrigin && !hasKey) continue;
    let updated = data.toString('utf8');
    if (hasOrigin) updated = updated.replaceAll(originMarker, origin);
    if (hasKey) updated = updated.replaceAll(keyMarker, key);
    const temp = file + '.patron-tmp';
    fs.writeFileSync(temp, updated);
    fs.renameSync(temp, file);
  }
}

function treeContains(root, marker) {
  for (const entry of fs.readdirSync(root, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !/\.(?:js|json|html|rsc|txt)$/.test(entry.name)) continue;
    if (fs.readFileSync(path.join(entry.parentPath, entry.name)).includes(marker)) return true;
  }
  return false;
}

if (require.main === module) {
  const needsOrigin = Boolean(process.env.PATRON_PUBLIC_URL) || treeContains('.next', originMarker);
  const needsKey = Boolean(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY) || treeContains('.next', keyMarker);
  if (needsOrigin || needsKey) {
    configure(
      '.next',
      needsOrigin ? (process.env.PATRON_PUBLIC_URL ?? '') : undefined,
      needsKey ? (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY ?? '') : undefined,
    );
  }
}
module.exports = { publicOrigin, publishableKey, configure };
