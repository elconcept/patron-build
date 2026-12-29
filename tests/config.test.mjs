import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { createHmac, randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ensureConfig } from '../runtime/config.mjs';

const REQUIRED = [
  'POSTGRES_PASSWORD',
  'JWT_SECRET',
  'ROUTER_TOKEN',
  'PG_META_CRYPTO_KEY',
  'ANON_KEY',
  'SERVICE_ROLE_KEY',
  'DASHBOARD_USERNAME',
  'DASHBOARD_PASSWORD',
  'MINIO_ROOT_USER',
  'MINIO_ROOT_PASSWORD',
  'PATRON_ADMIN_EMAIL',
  'PATRON_ADMIN_PASSWORD',
  'DOWNLOAD_SIGNING_SECRET',
  'USER_API_KEYS_ENCRYPTION_SECRET',
];

const dirs = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const privateDir = () => {
  const dir = mkdtempSync(join(tmpdir(), 'patron-config-test-'));
  chmodSync(dir, 0o700);
  dirs.push(dir);
  return dir;
};

const randomText = (prefix = 'synthetic') =>
  `${prefix}-${randomBytes(12).toString('hex')}`;

const tokenFor = (role, secret, header = { alg: 'HS256', typ: 'JWT' }) => {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const part = `${encode(header)}.${encode({ role })}`;
  const signature = createHmac('sha256', secret).update(part).digest('base64url');
  return `${part}.${signature}`;
};

const decodeJwt = (token) => {
  const [encodedHeader, encodedPayload, signature] = token.split('.');
  return {
    header: JSON.parse(Buffer.from(encodedHeader, 'base64url').toString('utf8')),
    payload: JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8')),
    signingInput: `${encodedHeader}.${encodedPayload}`,
    signature,
  };
};

const writeRaw = (file, contents, mode = 0o600) => {
  writeFileSync(file, contents, { mode });
  chmodSync(file, mode);
};

test('creates a private complete dotenv atomically and returns its map', () => {
  const dir = privateDir();
  const file = join(dir, 'runtime.env');

  const result = ensureConfig(file);

  assert.equal(Object.getPrototypeOf(result), Object.prototype);
  assert.deepEqual(Object.keys(result).sort(), [...REQUIRED].sort());
  assert.equal(lstatSync(file).mode & 0o777, 0o600);
  assert.equal(lstatSync(file).isFile(), true);
  assert.deepEqual(readdirSync(dir), ['runtime.env']);

  const raw = readFileSync(file, 'utf8');
  assert.match(raw, /\n$/);
  assert.equal(raw.includes('\r'), false);
  const lines = raw.trimEnd().split('\n');
  assert.equal(lines.length, REQUIRED.length);
  const parsed = {};
  for (const line of lines) {
    const match = /^([A-Z][A-Z0-9_]*)=(.+)$/.exec(line);
    assert.ok(match, 'each generated line is a single simple KEY=value entry');
    parsed[match[1]] = match[2];
  }
  assert.deepEqual(parsed, result);

  for (const key of REQUIRED) {
    assert.equal(typeof result[key], 'string');
    assert.ok(result[key].length > 0);
    assert.doesNotMatch(result[key], /[\r\n\0]/);
  }

  assert.match(result.DOWNLOAD_SIGNING_SECRET, /^[0-9a-f]{64}$/);
  assert.match(result.USER_API_KEYS_ENCRYPTION_SECRET, /^[0-9a-f]{64}$/);
  assert.notEqual(result.DOWNLOAD_SIGNING_SECRET, result.USER_API_KEYS_ENCRYPTION_SECRET);
  assert.match(result.PATRON_ADMIN_EMAIL, /^[^\s@]+@[^\s@]+\.[^\s@]+$/);
  assert.doesNotMatch(result.DASHBOARD_USERNAME, /\s/);
  assert.doesNotMatch(result.MINIO_ROOT_USER, /\s/);

  const secretValues = [
    result.POSTGRES_PASSWORD,
    result.JWT_SECRET,
    result.DASHBOARD_PASSWORD,
    result.MINIO_ROOT_PASSWORD,
    result.PATRON_ADMIN_PASSWORD,
    result.DOWNLOAD_SIGNING_SECRET,
    result.USER_API_KEYS_ENCRYPTION_SECRET,
  ];
  assert.equal(new Set(secretValues).size, secretValues.length);
  for (const value of secretValues) assert.ok(value.length >= 32);

  for (const [key, role] of [
    ['ANON_KEY', 'anon'],
    ['SERVICE_ROLE_KEY', 'service_role'],
  ]) {
    const jwt = decodeJwt(result[key]);
    assert.equal(jwt.header.alg, 'HS256');
    assert.equal(jwt.payload.role, role);
    const expected = createHmac('sha256', result.JWT_SECRET)
      .update(jwt.signingInput)
      .digest('base64url');
    assert.equal(jwt.signature, expected);
  }
  assert.notEqual(result.ANON_KEY, result.SERVICE_ROLE_KEY);
});

test('accepts explicit synthetic overrides and extra simple Compose variables', () => {
  const dir = privateDir();
  const file = join(dir, 'runtime.env');
  const jwtSecret = randomBytes(32).toString('hex');
  const overrides = {
    POSTGRES_PASSWORD: randomText('postgres'),
    JWT_SECRET: jwtSecret,
    PATRON_MODELS: `synthetic/${randomBytes(4).toString('hex')},local-${randomBytes(4).toString('hex')}`,
    FRONTEND_URL: `https://${randomBytes(6).toString('hex')}.example.invalid`,
  };

  const result = ensureConfig(file, overrides);

  for (const [key, value] of Object.entries(overrides)) {
    assert.equal(result[key], value);
  }
  for (const key of REQUIRED) assert.ok(result[key].length > 0);

  const raw = readFileSync(file, 'utf8');
  assert.match(raw, new RegExp(`^PATRON_MODELS=${overrides.PATRON_MODELS}$`, 'm'));
  assert.match(raw, new RegExp(`^FRONTEND_URL=${overrides.FRONTEND_URL}$`, 'm'));
  assert.match(raw, new RegExp(`^JWT_SECRET=${jwtSecret}$`, 'm'));
  assert.equal(lstatSync(file).mode & 0o777, 0o600);

  const anon = decodeJwt(result.ANON_KEY);
  const service = decodeJwt(result.SERVICE_ROLE_KEY);
  for (const [jwt, role] of [[anon, 'anon'], [service, 'service_role']]) {
    assert.equal(jwt.header.alg, 'HS256');
    assert.equal(jwt.payload.role, role);
    const expected = createHmac('sha256', jwtSecret)
      .update(jwt.signingInput)
      .digest('base64url');
    assert.equal(jwt.signature, expected);
  }
});

test('preserves an existing valid file byte for byte and returns its values', () => {
  const dir = privateDir();
  const file = join(dir, 'runtime.env');
  const first = ensureConfig(file, {
    PATRON_MODELS: randomText('models'),
  });
  const before = readFileSync(file);
  const beforeStat = lstatSync(file);

  const second = ensureConfig(file, {
    PATRON_MODELS: randomText('different'),
    POSTGRES_PASSWORD: randomText('different'),
  });

  assert.deepEqual(readFileSync(file), before);
  assert.equal(lstatSync(file).mode, beforeStat.mode);
  assert.equal(lstatSync(file).mtimeMs, beforeStat.mtimeMs);
  assert.deepEqual(second, first);
});

test('rejects existing symlinks, wrong permissions, malformed lines and incomplete files', () => {
  const dir = privateDir();
  const real = join(dir, 'real.env');
  ensureConfig(real);
  const realBefore = readFileSync(real);

  const link = join(dir, 'link.env');
  symlinkSync(real, link);
  assert.throws(() => ensureConfig(link), /symlink/i);
  assert.deepEqual(readFileSync(real), realBefore);

  const wrongMode = join(dir, 'wrong-mode.env');
  ensureConfig(wrongMode);
  chmodSync(wrongMode, 0o644);
  assert.throws(() => ensureConfig(wrongMode), /permission|0600|mode/i);
  assert.equal(lstatSync(wrongMode).mode & 0o777, 0o644);

  const incomplete = join(dir, 'incomplete.env');
  ensureConfig(incomplete);
  const incompleteLines = readFileSync(incomplete, 'utf8')
    .split('\n')
    .filter((line) => line && !line.startsWith('MINIO_ROOT_PASSWORD='));
  writeRaw(incomplete, `${incompleteLines.join('\n')}\n`);
  const incompleteBefore = readFileSync(incomplete);
  assert.throws(() => ensureConfig(incomplete), /missing|required/i);
  assert.deepEqual(readFileSync(incomplete), incompleteBefore);

  const emptyRequired = join(dir, 'empty.env');
  ensureConfig(emptyRequired);
  const emptied = readFileSync(emptyRequired, 'utf8')
    .replace(/^POSTGRES_PASSWORD=.*$/m, 'POSTGRES_PASSWORD=');
  writeRaw(emptyRequired, emptied);
  assert.throws(() => ensureConfig(emptyRequired), /empty|missing|required/i);

  const multiline = join(dir, 'multiline.env');
  ensureConfig(multiline);
  const injected = readFileSync(multiline, 'utf8')
    .replace(/^PATRON_ADMIN_EMAIL=.*$/m, 'PATRON_ADMIN_EMAIL="synthetic\nINJECTED=yes"');
  writeRaw(multiline, injected);
  const injectedBefore = readFileSync(multiline);
  assert.throws(() => ensureConfig(multiline), /invalid|multiline|single-line/i);
  assert.deepEqual(readFileSync(multiline), injectedBefore);

  const duplicate = join(dir, 'duplicate.env');
  ensureConfig(duplicate);
  writeRaw(duplicate, `${readFileSync(duplicate, 'utf8')}PATRON_ADMIN_EMAIL=${randomText('duplicate')}\n`);
  assert.throws(() => ensureConfig(duplicate), /duplicate/i);
});

test('rejects incompatible or missing required values in existing files', () => {
  const dir = privateDir();
  const file = join(dir, 'runtime.env');
  const initial = ensureConfig(file);
  const good = readFileSync(file, 'utf8');

  const badSecret = good.replace(
    /^DOWNLOAD_SIGNING_SECRET=.*$/m,
    `DOWNLOAD_SIGNING_SECRET=${randomBytes(16).toString('hex')}`,
  );
  writeRaw(file, badSecret);
  assert.throws(() => ensureConfig(file), /DOWNLOAD_SIGNING_SECRET|hex|secret/i);

  const wrongRole = good.replace(
    /^ANON_KEY=.*$/m,
    `ANON_KEY=${tokenFor('service_role', initial.JWT_SECRET)}`,
  );
  writeRaw(file, wrongRole);
  assert.throws(() => ensureConfig(file), /ANON_KEY|role|JWT/i);

  const wrongSignature = good.replace(
    /^SERVICE_ROLE_KEY=.*$/m,
    `SERVICE_ROLE_KEY=${tokenFor('service_role', randomBytes(32).toString('hex'))}`,
  );
  writeRaw(file, wrongSignature);
  assert.throws(() => ensureConfig(file), /SERVICE_ROLE_KEY|signature|JWT/i);

  const badHeader = good.replace(
    /^ANON_KEY=.*$/m,
    `ANON_KEY=${tokenFor('anon', initial.JWT_SECRET, { alg: 'none', typ: 'JWT' })}`,
  );
  writeRaw(file, badHeader);
  assert.throws(() => ensureConfig(file), /ANON_KEY|HS256|JWT/i);
});

test('rejects malformed, empty or non-string overrides without touching the file', () => {
  const dir = privateDir();
  const file = join(dir, 'runtime.env');

  for (const overrides of [
    null,
    [],
    'env',
    { 'bad-name': randomText('value') },
    { PATRON_MODELS: `${randomText('a')}\nINJECTED=${randomText('b')}` },
    { PATRON_MODELS: `${randomText('a')}\rINJECTED=${randomText('b')}` },
    { PATRON_MODELS: `synthetic\0value` },
    { PATRON_MODELS: 42 },
    { POSTGRES_PASSWORD: '' },
    { DOWNLOAD_SIGNING_SECRET: randomBytes(8).toString('hex') },
  ]) {
    assert.throws(() => ensureConfig(file, overrides), /override|config|invalid|required|hex|single-line/i);
    assert.equal(existsSync(file), false);
  }
  assert.deepEqual(readdirSync(dir), []);
});

test('does not follow a symlink or overwrite a file created concurrently', () => {
  const dir = privateDir();
  const target = join(dir, 'target.env');
  const link = join(dir, 'runtime.env');
  writeRaw(target, 'synthetic-target\n', 0o600);
  symlinkSync(target, link);
  assert.throws(() => ensureConfig(link), /symlink/i);
  assert.equal(readFileSync(target, 'utf8'), 'synthetic-target\n');

  const existing = join(dir, 'existing.env');
  const contents = (() => {
    const seed = join(dir, 'seed.env');
    ensureConfig(seed);
    return readFileSync(seed, 'utf8');
  })();
  writeRaw(existing, contents);
  const before = readFileSync(existing);
  assert.doesNotThrow(() => ensureConfig(existing, { PATRON_MODELS: randomText('ignored') }));
  assert.deepEqual(readFileSync(existing), before);
  assert.equal(existsSync(`${existing}.tmp`), false);
});

test('rejects unsafe interpolation, inconsistent secrets, expired JWT and short passwords', () => {
  const dir = privateDir();
  const file = join(dir, '.env');
  const same = randomBytes(32).toString('hex');
  for (const overrides of [
    { PG_META_CRYPTO_KEY: 'short' }, { ROUTER_TOKEN: 'short' },
    { POSTGRES_PASSWORD: '12345' }, { JWT_SECRET: 'short' },
    { PATRON_ADMIN_PASSWORD: 'short' }, { MINIO_ROOT_PASSWORD: 'short' },
    { DASHBOARD_PASSWORD: 'short' }, { MINIO_ROOT_USER: 'bad:user' },
    { DOWNLOAD_SIGNING_SECRET: same, USER_API_KEYS_ENCRYPTION_SECRET: same },
    { SAMPLE: '${SECRET}' }, { SAMPLE: ' # comment' }, { SAMPLE: 'trailing ' },
    { PATRON_ADMIN_EMAIL: 'bad' }, { COMPOSE_FILE: '/tmp/other' },
    { POSTGRES_PASSWORD: 'unsafe@url'.repeat(4) },
  ]) {
    assert.throws(() => ensureConfig(file, overrides));
    assert.equal(existsSync(file), false);
  }
  const config = ensureConfig(file);
  assert.match(config.PG_META_CRYPTO_KEY, /^[0-9a-f]{64}$/);
  assert.match(config.ROUTER_TOKEN, /^[0-9a-f]{64}$/);
  const encode = v => Buffer.from(JSON.stringify(v)).toString('base64url');
  const part = encode({alg:'HS256'}) + '.' + encode({role:'anon', exp:1});
  const expired = part + '.' + createHmac('sha256', config.JWT_SECRET).update(part).digest('base64url');
  writeRaw(file, readFileSync(file, 'utf8').replace(config.ANON_KEY, expired));
  assert.throws(() => ensureConfig(file), /JWT/);
});

test('concurrent generators return only the winner and leave no temporary files', async () => {
  const { promisify } = await import('node:util');
  const { execFile } = await import('node:child_process');
  const dir = privateDir();
  const script = `
    import { ensureConfig } from './runtime/config.mjs';
    import { readFileSync } from 'node:fs';
    const name = process.argv[1];
    const actual = ensureConfig(name);
    const lines = readFileSync(name,'utf8').trimEnd().split('\\n');
    if (!lines.every(line => {
      const i = line.indexOf('=');
      return actual[line.slice(0,i)] === line.slice(i+1);
    })) process.exit(1);
  `;
  const children = await Promise.all(Array.from({ length: 5 }, () =>
    promisify(execFile)(process.execPath, ['--input-type=module', '-e', script, join(dir, '.env')])));
  assert.ok(children.every(r => !r.stdout && !r.stderr));
  assert.deepEqual(readdirSync(dir), ['.env']);
});
