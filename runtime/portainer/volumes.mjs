// Portainer / Compose receives one YAML and one host PATRON_DATA_DIR bind mount.
// Render per-service runtime files under /data/runtime/<service>, without sharing
// the full installation secret bundle across containers.
import { readFileSync, writeFileSync, cpSync, chmodSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';

const root = '/opt/stack';
const upstream = root + '/supabase/volumes/';
const runtimeRoot = '/data/runtime';
const { services } = JSON.parse(readFileSync('/tmp/settings.json', 'utf8'));
const env = parseEnv(readFileSync('/data/install/install.env', 'utf8'));
const quote = v => "'" + String(v).replaceAll("'", "'\\''") + "'";
function write(service, file, text, mode = 0o444) {
  const path = join(runtimeRoot, service, file);
  writeFileSync(path, text);
  chmodSync(path, mode);
}
function profile(name, values) {
  const entries = Object.entries(values).map(([k, v]) => 'export ' + k + '=' + quote(v ?? ''));
  write(name, 'env', entries.join('\n') + '\n');
}
function copy(service, file, source) {
  const target = join(runtimeRoot, service, file);
  cpSync(source, target, { recursive: true });
  chmodSync(target, 0o444);
}
const publishableKey = env.SUPABASE_PUBLISHABLE_KEY || env.ANON_KEY;
if (!publishableKey) {
  throw new Error('Missing SUPABASE_PUBLISHABLE_KEY in /data/install/install.env');
}
// The upstream Realtime healthcheck interpolates ANON_KEY from its .env.
services.realtime.environment.ANON_KEY = env.ANON_KEY;
for (const name of ['db','auth','api-gw','storage','meta','studio','functions','supavisor','realtime']) {
  profile(name, services[name].environment);
}
const rest = services.rest.environment;
write('rest', 'jwt', rest.PGRST_JWT_SECRET);
rest.PGRST_JWT_SECRET = '@/run/patron/jwt';
write('rest', 'postgrest.conf', Object.entries(rest).map(([key, value]) =>
  (key === 'PGRST_APP_SETTINGS_JWT_EXP' ? 'app.settings.jwt_exp' : key.slice(6).toLowerCase().replaceAll('_', '-')) +
  ' = ' + JSON.stringify(value)).join('\n') + '\n');
for (const file of ['webhooks','jwt','roles','privileges','_supabase','logs','pooler','realtime']) {
  copy('db', file + '.sql', upstream + 'db/' + file + '.sql');
}
copy('db', 'schema.sql', root + '/schema.sql');
copy('db', 'initialize.sh', root + '/initialize.sh');
for (const file of ['envoy.yaml','cds.yaml','lds.template.yaml','docker-entrypoint.sh']) {
  copy('api-gw', file, upstream + 'api/envoy/' + file);
}
copy('realtime', 'docker-entrypoint.sh', upstream + 'realtime/docker-entrypoint.sh');
copy('supavisor', 'pooler.exs', upstream + 'pooler/pooler.exs');
cpSync(upstream + 'functions', '/data/supabase/functions', { recursive: true, force: false });
// The generator runs under umask 077. Only the shipped public function
// directories need traversal from Studio and the Edge Runtime.
for (const dir of ['main', 'main/events', 'hello']) {
  chmodSync(join('/data/supabase/functions', dir), 0o755);
}
const siteUrl = new URL(process.env.SITE_URL);
const scheme = siteUrl.protocol.replace(':', '');
const nginxConf = readFileSync(root + '/nginx.conf', 'utf8')
  .replaceAll('__PATRON_PUBLIC_URL__', siteUrl.origin)
  .replaceAll('__PATRON_PUBLIC_SCHEME__', scheme);
if (nginxConf.includes('__PATRON_PUBLIC_URL__') || nginxConf.includes('__PATRON_PUBLIC_SCHEME__')) {
  throw new Error('Unresolved placeholder in nginx.conf');
}
write('web', 'nginx.conf', nginxConf);
copy('account', 'connectors.mjs', root + '/connectors.mjs');
copy('account', 'account.mjs', root + '/account.mjs');
copy('account', 'configure.sh', root + '/configure.sh');
const { MINIO_ROOT_USER, MINIO_ROOT_PASSWORD, DOWNLOAD_SIGNING_SECRET, USER_API_KEYS_ENCRYPTION_SECRET, SERVICE_ROLE_KEY } = env;
profile('minio', { MINIO_ROOT_USER, MINIO_ROOT_PASSWORD });
profile('backend', {
  R2_ACCESS_KEY_ID: MINIO_ROOT_USER, R2_SECRET_ACCESS_KEY: MINIO_ROOT_PASSWORD,
  DOWNLOAD_SIGNING_SECRET, USER_API_KEYS_ENCRYPTION_SECRET, SUPABASE_SECRET_KEY: SERVICE_ROLE_KEY,
  FRONTEND_URL: siteUrl.origin,
});
profile('frontend', {
  SUPABASE_SECRET_KEY: SERVICE_ROLE_KEY,
  PATRON_PUBLIC_URL: siteUrl.origin,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY: publishableKey,
});
profile('account', {
  SERVICE_ROLE_KEY,
  PUBLIC_KEY: publishableKey,
  PATRON_ADMIN_EMAIL: env.PATRON_ADMIN_EMAIL ?? process.env.PATRON_ADMIN_EMAIL ?? 'admin@patron.local',
  PATRON_ADMIN_EMAILS: env.PATRON_ADMIN_EMAIL ?? process.env.PATRON_ADMIN_EMAIL ?? 'admin@patron.local',
  PATRON_ADMIN_PASSWORD: env.PATRON_ADMIN_PASSWORD ?? '',
});
