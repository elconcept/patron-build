#!/usr/bin/env node
// Fresh-install initializer for an empty patrom-stack root.
// Thin orchestration only: generates coherent local secrets and writes the
// retained-input files that stack.mjs verifies but never creates. Database,
// bucket and SQLite stores are created by their own engines on first start;
// no markers are fabricated here. Refuses to touch a root that already
// contains private inputs or data (render outputs are allowed).
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHmac, randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const execute = promisify(execFile);

const here = path.dirname(fileURLToPath(import.meta.url));
const b64url = (buf) => Buffer.from(buf).toString('base64url');
const hex = (n) => randomBytes(n).toString('hex');
function jwt(secret, role) {
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64url(JSON.stringify({ role, iss: 'supabase', iat: now, exp: now + 10 * 365 * 24 * 3600 }));
  const sig = createHmac('sha256', secret).update(`${head}.${body}`).digest('base64url');
  return `${head}.${body}.${sig}`;
}
function makeKeys() {
  const jwtSecret = hex(32);
  return { jwtSecret, anonKey: jwt(jwtSecret, 'anon'), serviceKey: jwt(jwtSecret, 'service_role') };
}
async function exists(p) { try { await fs.lstat(p); return true; } catch { return false; } }
async function write(root, rel, contents, mode = 0o600) {
  const file = path.join(root, rel);
  await fs.mkdir(path.dirname(file), { recursive: true, mode: 0o755 });
  await fs.writeFile(file, contents, { mode, flag: 'wx' });
}
const env = (pairs) => Object.entries(pairs).map(([k, v]) => `${k}=${v}`).join('\n') + '\n';

async function copySeed(root) {
  const seedRoot = path.join(here, 'seed', 'supabase', 'volumes');
  const walk = async (dir, rel) => {
    for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
      const r = path.join(rel, entry.name);
      if (entry.isDirectory()) await walk(path.join(dir, entry.name), r);
      else {
        const dest = path.join(root, 'supabase', 'volumes', r);
        await fs.mkdir(path.dirname(dest), { recursive: true, mode: 0o755 });
        await fs.copyFile(path.join(dir, entry.name), dest);
        await fs.chmod(dest, 0o644);
      }
    }
  };
  await walk(seedRoot, '');
}

async function init({ root, origin, edgeNetwork, ocrBind, keys, geminiKey, adminEmail, dbImage, allowUsProviders }) {
  if (!path.isAbsolute(root) || path.basename(root) !== 'patrom-stack') throw new Error('Root must be an absolute path named patrom-stack');
  // Refuse existing deployments: any private input or data path present
  // means this is not a fresh root. Render outputs (compose.yaml,
  // deployment-lock.json, stack.mjs, stack.sh, operator-launcher.mjs,
  // overlay/releases, overlay/update-state) are the only allowed content.
  for (const rel of ['.env', 'deployment-daemon.json', 'patron', 'supabase', 'minio', 'overlay/private', 'overlay/ocr-state']) {
    if (await exists(path.join(root, rel))) throw new Error(`Refusing fresh init: ${rel} already exists in root`);
  }
  await fs.mkdir(root, { recursive: true, mode: 0o755 });
  const pgPassword = hex(24);
  const minioUser = 'patron';
  const minioPassword = hex(24);
  const dashboardPassword = hex(16);
  const ocrToken = hex(32);

  await write(root, '.env', env({
    PATRON_OCR_BIND_ADDRESS: ocrBind,
    PATRON_EDGE_NETWORK: edgeNetwork,
    PATRON_PRIVATE_GID: process.env.PATRON_PRIVATE_GID || '1100',
  }));
  await write(root, 'supabase/stack.env', env({
    POSTGRES_HOST: 'db', POSTGRES_PORT: '5432', POSTGRES_DB: 'postgres', POSTGRES_PASSWORD: pgPassword,
    JWT_SECRET: keys.jwtSecret, JWT_EXPIRY: '3600', JWT_KEYS: '', JWT_JWKS: '',
    ANON_KEY: keys.anonKey, SERVICE_ROLE_KEY: keys.serviceKey,
    ANON_KEY_ASYMMETRIC: '', SERVICE_ROLE_KEY_ASYMMETRIC: '',
    SUPABASE_PUBLISHABLE_KEY: keys.anonKey, SUPABASE_SECRET_KEY: keys.serviceKey,
    SUPABASE_PUBLIC_URL: origin, API_EXTERNAL_URL: `${origin}/auth/v1`, SITE_URL: origin,
    ADDITIONAL_REDIRECT_URLS: '',
    DASHBOARD_USERNAME: 'supabase', DASHBOARD_PASSWORD: dashboardPassword,
    SECRET_KEY_BASE: hex(48), REALTIME_DB_ENC_KEY: hex(8), VAULT_ENC_KEY: hex(16),
    PG_META_CRYPTO_KEY: hex(32),
    ENABLE_EMAIL_SIGNUP: 'true', ENABLE_EMAIL_AUTOCONFIRM: 'true',
    ENABLE_ANONYMOUS_USERS: 'false', ENABLE_PHONE_SIGNUP: 'false', ENABLE_PHONE_AUTOCONFIRM: 'false',
    MAILER_URLPATHS_CONFIRMATION: '/auth/v1/verify', MAILER_URLPATHS_INVITE: '/auth/v1/verify',
    MAILER_URLPATHS_RECOVERY: '/auth/v1/verify', MAILER_URLPATHS_EMAIL_CHANGE: '/auth/v1/verify',
    SMTP_ADMIN_EMAIL: 'admin@example.invalid', SMTP_HOST: 'localhost', SMTP_PORT: '2500',
    SMTP_USER: 'fake', SMTP_PASS: 'fake', SMTP_SENDER_NAME: 'Patron',
    PGRST_DB_SCHEMAS: 'public,graphql_public', PGRST_DB_MAX_ROWS: '1000', PGRST_DB_EXTRA_SEARCH_PATH: 'public',
    POOLER_TENANT_ID: 'patron', POOLER_DEFAULT_POOL_SIZE: '20', POOLER_MAX_CLIENT_CONN: '100', POOLER_DB_POOL_SIZE: '5',
    GLOBAL_S3_BUCKET: 'stub', REGION: 'stub', STORAGE_TENANT_ID: 'stub',
    S3_PROTOCOL_ACCESS_KEY_ID: hex(16), S3_PROTOCOL_ACCESS_KEY_SECRET: hex(32),
    FUNCTIONS_VERIFY_JWT: 'false', IMGPROXY_AUTO_WEBP: 'true',
    STUDIO_DEFAULT_ORGANIZATION: 'Patron', STUDIO_DEFAULT_PROJECT: 'Patron', OPENAI_API_KEY: '',
  }));
  await write(root, 'patron/backend.env', env({
    PORT: '3001', FRONTEND_URL: origin,
    DOWNLOAD_SIGNING_SECRET: hex(32), USER_API_KEYS_ENCRYPTION_SECRET: hex(32),
    PATRON_ADMIN_EMAILS: adminEmail || 'e2e@xlap.invalid',
    PATRON_DB_BACKEND: 'supabase', SUPABASE_URL: 'http://api-gw:8000',
    SUPABASE_SECRET_KEY: keys.serviceKey,
    PATRON_DB_PATH: '/app/data/patron.db',
    PATRON_STORAGE: 'r2', R2_ENDPOINT_URL: 'http://minio:9000', R2_PUBLIC_ENDPOINT_URL: origin,
    R2_ACCESS_KEY_ID: minioUser, R2_SECRET_ACCESS_KEY: minioPassword, R2_BUCKET_NAME: 'patron',
    PATRON_LLM_CONFIG: '/app/llm.json',
    ...(allowUsProviders ? { ALLOW_US_PROVIDERS: 'true' } : {}),
    ...(geminiKey ? { GEMINI_API_KEY: geminiKey } : {}),
  }));
  await write(root, 'patron/frontend.env', env({
    NEXT_PUBLIC_SUPABASE_URL: origin,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY: keys.anonKey,
    NEXT_PUBLIC_API_BASE_URL: `${origin}/backend`,
  }), 0o644);
  // Exchangeable runtime LLM contract: models/endpoints only, secrets stay
  // in backend.env and are referenced by env-var name. Overlay status is
  // copied explicitly from the deployment lock; missing status is a hard
  // error, never a silent fallback to hardcoded overlay assumptions.
  let overlays = null;
  try {
    const lock = JSON.parse(await fs.readFile(path.join(root, 'deployment-lock.json'), 'utf8'));
    overlays = lock.manifest?.overlays || null;
  } catch { /* handled below */ }
  if (!overlays?.mode) throw new Error('Overlay status missing in deployment-lock.json; refusing silent fallback');
  await write(root, 'patron/llm.json', JSON.stringify({
    schemaVersion: 1,
    overlay: overlays,
    providers: {
      gemini: { baseUrl: null, apiKeyEnv: 'GEMINI_API_KEY' },
      openai: { baseUrl: null, apiKeyEnv: 'OPENAI_API_KEY' },
      anthropic: { baseUrl: null, apiKeyEnv: 'ANTHROPIC_API_KEY' },
      openrouter: { baseUrl: null, apiKeyEnv: 'OPENROUTER_API_KEY' },
    },
    models: { default: 'gemini-3-flash-preview', helper: 'gemini-3-flash-preview' },
  }, null, 2) + '\n', 0o644);
  await write(root, 'patron/Caddyfile', `:3000 {
	handle_path /backend/* {
		reverse_proxy backend:3001 {
			flush_interval -1
		}
	}
	handle /auth/v1/* {
		reverse_proxy api-gw:8000
	}
	handle /rest/v1/* {
		reverse_proxy api-gw:8000
	}
	handle /storage/v1/* {
		reverse_proxy api-gw:8000
	}
	handle /realtime/v1/* {
		reverse_proxy api-gw:8000
	}
	handle /functions/v1/* {
		reverse_proxy api-gw:8000
	}
	handle /patron/* {
		reverse_proxy minio:9000 {
			header_up Host minio:9000
		}
	}
	handle {
		reverse_proxy frontend:3000
	}
}
`, 0o644);
  await write(root, 'minio/.env', env({ MINIO_ROOT_USER: minioUser, MINIO_ROOT_PASSWORD: minioPassword }));
  // Explicit test OCR adapter: deterministic, no Azure. Replace both files
  // with the private skill for a production deployment.
  await write(root, 'overlay/private/ocr/skill/scripts/azure_credentials.py',
    '# Test adapter credentials (fresh-install placeholder, no Azure).\nAZURE_ENDPOINT = "http://127.0.0.1.invalid"\nAZURE_API_KEY = "test-adapter"\n', 0o644);
  await write(root, 'overlay/private/ocr/skill/scripts/adi_convert.py', `"""Explicit test OCR adapter written by fresh-install init.
Deterministic markdown, no cloud call. Replace with the private skill
for production OCR."""
from pathlib import Path

OPTIONS = {}


class ConversionError(Exception):
    pass


class AzureClient:
    def __init__(self, endpoint, key):
        self.endpoint = endpoint
        self.key = key


def prepare_chunks(source_path):
    return [source_path], 1


def convert_pdf(source, pdf_path, result_dir, client):
    import json
    content = "[Page 1]\\nTest OCR adapter output."
    result = {
        "source": {"page_count": 1},
        "chunks": [{
            "response": {"analyzeResult": {
                "content": content,
                "pages": [{"pageNumber": 1, "spans": [{"offset": 0, "length": len(content)}]}],
            }},
            "page_map": [{"local_page": 1, "source_page": 1}],
        }],
    }
    out = Path(result_dir) / "adi.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(result))
    return {"adi_json": str(out)}
`, 0o644);
  await write(root, 'overlay/private/ocr/ocr-token', ocrToken + '\n', 0o640);
  await write(root, 'patron/mcp-state/mcp-drift-baseline.json', '{}\n', 0o644);
  for (const dir of ['patron/data', 'patron/model-cache', 'supabase/volumes/db/data',
    'supabase/volumes/storage', 'supabase/volumes/snippets', 'supabase/deno-cache',
    'supabase/db-config', 'minio/data', 'overlay/ocr-state', 'overlay/update-state']) {
    await fs.mkdir(path.join(root, dir), { recursive: true, mode: 0o755 });
  }
  // db-config bind shadows the image's named-volume content: provide the
  // pgsodium root key and conf.d the Postgres 17 image expects, otherwise
  // postgresql.conf fails on a fresh root.
  await fs.mkdir(path.join(root, 'supabase/db-config/conf.d'), { recursive: true, mode: 0o755 });
  if (dbImage) {
    // The bind shadows image config files (supautils/logging/read-replica
    // conf) that postgresql.conf includes; copy them from the pinned image
    // itself, the same content a fresh named volume would be seeded with.
    await execute('docker', ['run', '--rm', '-v', path.join(root, 'supabase/db-config') + ':/out',
      '--entrypoint', 'sh', dbImage, '-c', `cp -a /etc/postgresql-custom/. /out/ && rm -f /out/pgsodium_root.key && chown -R ${process.getuid()}:${process.getgid()} /out && chmod -R a+rX /out`]);
  }
  if (!(await exists(path.join(root, 'supabase/db-config/pgsodium_root.key')))) {
    await write(root, 'supabase/db-config/pgsodium_root.key', hex(32) + '\n', 0o644);
  }
  await copySeed(root);
  return { status: 'initialized', root, origin };
}

async function main(args) {
  const action = args.shift();
  const opts = {};
  while (args.length) { const k = args.shift(); if (!k.startsWith('--')) throw new Error('bad arg ' + k); opts[k.slice(2)] = args.shift(); }
  if (action === 'keys') {
    if (!opts.out) throw new Error('keys requires --out');
    await fs.writeFile(opts.out, JSON.stringify(makeKeys()), { mode: 0o600, flag: 'wx' });
    const keys = JSON.parse(await fs.readFile(opts.out, 'utf8'));
    // Only the public anon key is printed, for the frontend build.
    console.log(JSON.stringify({ anonKey: keys.anonKey }));
    return;
  }
  if (action === 'init') {
    if (!opts.root || !opts['keys-file']) throw new Error('init requires --root and --keys-file');
    const keys = JSON.parse(await fs.readFile(opts['keys-file'], 'utf8'));
    const result = await init({
      root: path.resolve(opts.root),
      origin: opts.origin || 'http://127.0.0.1:3000',
      edgeNetwork: opts['edge-network'] || 'cf_edge_apps',
      ocrBind: opts['ocr-bind'] || '127.0.0.1',
      keys,
      geminiKey: process.env.PATRON_INIT_GEMINI_API_KEY || '',
      adminEmail: opts['admin-email'] || '', dbImage: opts['db-image'] || '', allowUsProviders: opts['allow-us-providers'] === 'true',
    });
    console.log(JSON.stringify(result));
    return;
  }
  throw new Error('Use init-fresh.mjs keys --out FILE | init --root /abs/patrom-stack --keys-file FILE [--origin URL]');
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exitCode = 1; });
}
