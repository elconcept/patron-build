import {
  closeSync, constants, fchmodSync, fstatSync, fsyncSync, linkSync, openSync,
  readFileSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { dirname, join } from 'node:path';

const secrets = [
  'POSTGRES_PASSWORD', 'JWT_SECRET', 'DASHBOARD_PASSWORD', 'MINIO_ROOT_PASSWORD',
  'PATRON_ADMIN_PASSWORD', 'DOWNLOAD_SIGNING_SECRET', 'USER_API_KEYS_ENCRYPTION_SECRET',
  'PG_META_CRYPTO_KEY', 'ROUTER_TOKEN',
];
const required = [...secrets, 'ANON_KEY', 'SERVICE_ROLE_KEY', 'DASHBOARD_USERNAME',
  'MINIO_ROOT_USER', 'PATRON_ADMIN_EMAIL'];
const jwtRoles = { ANON_KEY: 'anon', SERVICE_ROLE_KEY: 'service_role' };
const hex = (bytes = 32) => randomBytes(bytes).toString('hex');
const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
const sign = (body, key) => createHmac('sha256', key).update(body).digest('base64url');
const now = () => Math.floor(Date.now() / 1000);

function jwt(role, key) {
  const iat = now();
  const header = encode({ alg: 'HS256', typ: 'JWT' });
  const payload = encode({ iss: 'supabase', role, iat, exp: iat + 10 * 365 * 86400 });
  const body = header + '.' + payload;
  return body + '.' + sign(body, key);
}

function checkJwt(token, key, role) {
  // Parse only authenticated values. Error messages must never quote the file.
  const [header, payload, signature] = token.split('.');
  const expected = sign(header + '.' + payload, key);
  if (!/^[\w-]+\.[\w-]+\.[\w-]{43}$/.test(token)
    || !timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return false;
  try {
    const decode = part => JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
    const claims = decode(payload);
    return decode(header).alg === 'HS256' && claims.role === role
      && Number.isSafeInteger(claims.exp) && claims.exp > now();
  } catch {
    return false;
  }
}

function simple(key, value) {
  if (!/^[A-Z][A-Z0-9_]*$/.test(key) || /^(COMPOSE|DOCKER|BUILDKIT)_/.test(key)
    || typeof value !== 'string' || /[\s\x00-\x1f\x7f"'$#\\]/.test(value)) {
    throw new Error('invalid single-line config value or name');
  }
}

function validate(values) {
  for (const name of required) {
    if (!values[name]) throw new Error('missing required config variable ' + name);
  }
  for (const name of secrets) {
    if (values[name].length < 32) throw new Error('invalid config secret length ' + name);
  }
  if (new Set(secrets.map(name => values[name])).size !== secrets.length) {
    throw new Error('config requires distinct secrets');
  }
  for (const name of ['DOWNLOAD_SIGNING_SECRET', 'USER_API_KEYS_ENCRYPTION_SECRET', 'PG_META_CRYPTO_KEY', 'ROUTER_TOKEN']) {
    if (!/^[0-9a-f]{64}$/.test(values[name])) throw new Error('invalid hex secret ' + name);
  }
  if (!/^[\w.-]+$/.test(values.POSTGRES_PASSWORD)
    || !/^[\w.-]{3,20}$/.test(values.MINIO_ROOT_USER)
    || !/^[\w.-]+$/.test(values.DASHBOARD_USERNAME)
    || !/^[^@]+@[^@]+\.[^@]+$/.test(values.PATRON_ADMIN_EMAIL)) {
    throw new Error('invalid config for database or administrator');
  }
  for (const [name, role] of Object.entries(jwtRoles)) {
    if (!checkJwt(values[name], values.JWT_SECRET, role)) throw new Error('invalid JWT ' + name);
  }
  return values;
}

function readExisting(path) {
  let fd;
  try {
    fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw new Error('cannot open config, symlinks are forbidden');
  }
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.uid !== process.getuid() || (stat.mode & 0o777) !== 0o600) {
      throw new Error('config must be your regular file with permissions 0600');
    }
    const values = {};
    for (const line of readFileSync(fd, 'utf8').split('\n')) {
      if (!line || line.startsWith('#')) continue;
      const i = line.indexOf('=');
      if (i <= 0) throw new Error('invalid config line');
      const key = line.slice(0, i), value = line.slice(i + 1);
      simple(key, value);
      if (Object.hasOwn(values, key)) throw new Error('duplicate config variable ' + key);
      values[key] = value;
    }
    return validate(values);
  } finally {
    closeSync(fd);
  }
}

export function ensureConfig(path, overrides = {}) {
  if (!overrides || typeof overrides !== 'object' || Array.isArray(overrides)) {
    throw new Error('invalid config overrides');
  }
  for (const entry of Object.entries(overrides)) simple(...entry);
  const existing = readExisting(path);
  if (existing) return existing;

  const values = {
    ...Object.fromEntries(secrets.map(key => [key, hex()])),
    DASHBOARD_USERNAME: 'patron_' + hex(6),
    MINIO_ROOT_USER: 'patron' + hex(6),
    PATRON_ADMIN_EMAIL: 'patron-admin-' + hex(6) + '@patron.local',
    ...overrides,
  };
  for (const [name, role] of Object.entries(jwtRoles)) values[name] ??= jwt(role, values.JWT_SECRET);
  validate(values);

  // The hard link publishes a fully written file, without replacing an earlier winner.
  const temp = join(dirname(path), '.env.new-' + hex(16));
  const fd = openSync(temp, 'wx', 0o600);
  try {
    try {
      fchmodSync(fd, 0o600);
      writeFileSync(fd, Object.entries(values).map(([k,v]) => k + '=' + v + '\n').join(''));
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    try {
      linkSync(temp, path);
    } catch (error) {
      if (error.code === 'EEXIST') {
        const winner = readExisting(path);
        if (winner) return winner;
      }
      throw new Error('cannot create config file');
    }
    return values;
  } finally {
    unlinkSync(temp);
  }
}
