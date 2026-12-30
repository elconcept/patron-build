import { createHash } from 'node:crypto';
import { chmodSync, linkSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { prepare } from '../../tools/guard.mjs';

const revision = 'a999533493fb15e2699f280eb032a0816e060b5a';
const root = 'https://raw.githubusercontent.com/supabase/supabase/' + revision + '/docker/volumes/';
const files = {
  'db/jwt.sql':'c1d3f5c01e44646c2e533c5a1c111821cc49cb5a4c2534e08cddad61d8fb0339',
  'db/privileges.sql':'29b76d5f1424297def911fae36b457871368a2ece870e5999e1f656a7a97cd4b',
  'db/roles.sql':'3ad717b225daa38aa982da26750f35641eb404e1eb5e69a763c22236ab96c1b2',
  'db/webhooks.sql':'46e79bea8f674e0d1fe875c44a12098e456f78e71bc84b4396898e66e5077a13',
  'api/envoy/cds.yaml':'b775ca60b6fe0693b81b7371b2b9da6770fc8dcb375355f3944df17c1357a97b',
  'api/envoy/docker-entrypoint.sh':'8a0c9503764de32ba39e0d81e73629457b13ec42ef19897e30e4918c996d0508',
  'api/envoy/envoy.yaml':'3697f23b0be9ec5b829f937c600eb9b878f1f778ab510b42ad5e4f14742447e9',
  'api/envoy/lds.template.yaml':'901925b051f83a9a8d0cd30b2a16087e21fd35dc76a010c62580b3f04bf34c74',
};
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

function present(path, digest) {
  const stat = lstatSync(path,{throwIfNoEntry:false});
  if (!stat) return false;
  if (!stat.isFile() || sha(readFileSync(path)) !== digest) {
    throw new Error('Changed input file. Review the schema and use a fresh project for a new database.');
  }
  return true;
}

// Keep the inode mounted by running services. Never replace another initialization.
export function saveInput(path, data) {
  const digest = sha(data);
  if (present(path,digest)) return;
  mkdirSync(dirname(path), {recursive:true});
  const dir = mkdtempSync(join(dirname(path), '.tmp-'));
  try {
    // umask 077 would otherwise hide these public, read-only bind mounts
    // from PostgreSQL and Envoy. Only touch the new file before publication.
    writeFileSync(join(dir,'file'), data, {flag:'wx',mode:0o600});
    chmodSync(join(dir,'file'),0o644);
    try { linkSync(join(dir,'file'), path); }
    catch (error) {
      if (error.code !== 'EEXIST' || !present(path,digest)) throw error;
    }
  } finally { rmSync(dir, {recursive:true,force:true}); }
}

export async function materialize(dir) {
  const temp = mkdtempSync(join(tmpdir(), 'patron-inputs-'));
  try {
    const copy = join(temp,'copy');
    prepare(copy);
    const sql = readFileSync(join(copy,'backend/schema.sql'));
    saveInput(join(dir,'schema.sql'),sql);
    await Promise.all(Object.entries(files).map(async ([name, digest]) => {
      const file = join(dir,name);
      if (present(file,digest)) return;
      const result = await fetch(root + name, {redirect:'error', signal:AbortSignal.timeout(60000)});
      const data = Buffer.from(await result.arrayBuffer());
      if (!result.ok || sha(data) !== digest) throw new Error('Unverified Supabase input ' + name);
      saveInput(file,data);
    }));
    return sha(sql);
  } finally {
    rmSync(temp,{recursive:true,force:true});
  }
}
