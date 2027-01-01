// Next.js inlines the provider origin and CSP at build time. Materialize
// only the reserved marker in the container's writable layer, before Next starts.
const fs = require('node:fs');
const path = require('node:path');
const marker = 'https://patron-origin.invalid';

function publicOrigin(raw) {
  let url;
  try { url = new URL(raw); } catch {}
  if (!url || !['https:', 'http:'].includes(url.protocol) || url.origin !== raw || raw === marker) {
    throw Error('PATRON_PUBLIC_URL must be an HTTP(S) origin without a path or trailing slash');
  }
  return url.origin;
}

function configure(root, raw) {
  const origin = publicOrigin(raw);
  for (const entry of fs.readdirSync(root, {recursive:true,withFileTypes:true})) {
    if (!entry.isFile() || !/\.(?:js|json|html|rsc|txt)$/.test(entry.name)) continue;
    const file = path.join(entry.parentPath,entry.name);
    const data = fs.readFileSync(file);
    if (!data.includes(marker)) continue;
    const updated = data.toString('utf8').replaceAll(marker,origin);
    const temp = file + '.patron-tmp';
    fs.writeFileSync(temp,updated);
    fs.renameSync(temp,file);
  }
}

if (require.main === module) {
  const manifest = fs.readFileSync('.next/routes-manifest.json','utf8');
  // Existing local builds have an explicit build-time address instead.
  if (process.env.PATRON_PUBLIC_URL || manifest.includes(marker)) {
    configure('.next',process.env.PATRON_PUBLIC_URL);
  }
}
module.exports = {publicOrigin,configure};
