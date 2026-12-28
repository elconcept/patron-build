import { test } from 'node:test';
import assert from 'node:assert/strict';
import { publicConfig } from '../tools/public-config.mjs';

const KEY_NAMES = [
  'NEXT_PUBLIC_API_BASE_URL',
  'NEXT_PUBLIC_SUPABASE_URL',
  'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY',
];

const b64url = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');

const jwt = (payload, header = { alg: 'HS256', typ: 'JWT' }) =>
  `${b64url(header)}.${b64url(payload)}.c2lnbmF0dXJl`;

const anonJwt = (extra = {}) => jwt({ role: 'anon', ...extra });

const validEnv = () => ({
  NEXT_PUBLIC_API_BASE_URL: 'https://api.example.com:8443/api/v1',
  NEXT_PUBLIC_SUPABASE_URL: 'http://localhost:54321/rest',
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY: 'sb_publishable_AbC123_-xyz',
});

test('returns exactly the three public entries unchanged', () => {
  const env = {
    ...validEnv(),
    NEXT_PUBLIC_SUPABASE_SECRET_KEY: 'sb_secret_not-returned',
    SUPABASE_SERVICE_ROLE_KEY: jwt({ role: 'service_role' }),
    ANTHROPIC_API_KEY: 'not-returned',
  };
  Object.freeze(env);

  const result = publicConfig(env);

  assert.deepEqual(Object.keys(result).sort(), [...KEY_NAMES].sort());
  assert.equal(result.NEXT_PUBLIC_API_BASE_URL, env.NEXT_PUBLIC_API_BASE_URL);
  assert.equal(result.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_URL);
  assert.equal(
    result.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY,
  );
  assert.equal(Object.getPrototypeOf(result), Object.prototype);
});

test('accepts http and https URLs with paths and ports', () => {
  for (const url of [
    'http://localhost:3001',
    'http://localhost:3001/',
    'https://example.com',
    'https://example.com/base/path',
    'https://example.com:8443/a/b/c',
    'http://127.0.0.1:54321/rest/v1',
    'https://[::1]:3000/api',
    'https://example.com/%20encoded/path',
  ]) {
    const env = validEnv();
    env.NEXT_PUBLIC_API_BASE_URL = url;
    env.NEXT_PUBLIC_SUPABASE_URL = url;
    assert.doesNotThrow(() => publicConfig(env));
  }
});

test('accepts legacy anon JWT and sb_publishable_ keys', () => {
  for (const key of [
    'sb_publishable_abc123',
    'sb_publishable_AbC123_-xyz',
    anonJwt(),
    anonJwt({ iss: 'supabase', ref: 'project' }),
  ]) {
    const env = validEnv();
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY = key;
    assert.equal(publicConfig(env).NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY, key);
  }
});

test('rejects malformed env and missing or non-string public values', () => {
  for (const env of [null, undefined, [], 'env', 42]) {
    assert.throws(() => publicConfig(env), /env/i);
  }

  for (const name of KEY_NAMES) {
    const missing = validEnv();
    delete missing[name];
    assert.throws(() => publicConfig(missing), new RegExp(name));

    for (const value of [undefined, null, 42, true, {}, []]) {
      const env = validEnv();
      env[name] = value;
      assert.throws(() => publicConfig(env), new RegExp(name));
    }
  }
});

test('rejects invalid URLs without leaking their values', () => {
  const invalidUrls = [
    'https://user:LEAKPASS@example.com',
    'https://LEAKUSER@example.com',
    'https://:LEAKPASS@example.com',
    'https://example.com/?LEAKQUERY=1',
    'https://example.com?LEAKQUERY=1',
    'https://example.com/?',
    'https://example.com/#LEAKHASH',
    'https://example.com/#',
    'https://example.com/\nLEAKNEWLINE',
    'https://example.com/\tLEAKTAB',
    'https://example.com/ LEAKSPACE',
    'https://example.com/\r\n',
    'ftp://example.com/file',
    'file:///etc/passwd',
    'javascript:alert(1)',
    'data:text/plain,LEAKDATA',
    'not-a-url-LEAKINVALID',
    '//example.com',
    'http://',
    'http:///path',
    'https://example.com:99999',
    'https://example.com:abc',
    'https://example.com\\LEAKBACKSLASH',
    '',
    '   ',
  ];

  for (const name of ['NEXT_PUBLIC_API_BASE_URL', 'NEXT_PUBLIC_SUPABASE_URL']) {
    for (const value of invalidUrls) {
      const env = validEnv();
      env[name] = value;
      assert.throws(
        () => publicConfig(env),
        (error) => {
          assert.match(error.message, new RegExp(name));
          assert.ok(!error.message.includes('LEAK'), `error message leaked URL material: ${error.message}`);
          assert.ok(!error.message.includes('user:'), 'error message leaked URL credential form');
          assert.ok(!error.message.includes(value) || value === '', 'error message contains rejected URL');
          return true;
        },
      );
    }
  }
});

test('rejects secret or malformed keys without leaking their values', () => {
  const invalidKeys = [
    'LEAKSERVICE',
    'sb_secret_LEAKSERVICE',
    'service_role',
    'eyJhbGciOiJIUzI1NiJ9.LEAKPAYLOAD.c2ln',
    jwt({ role: 'service_role', secret: 'LEAKJWT' }),
    jwt({ role: 'authenticated' }),
    jwt({ role: '' }),
    jwt({}),
    jwt({ role: 'anon' }, { alg: 'none' }).replace(/\.[^.]+$/, '.'),
    'eyJub3QganNvbg.LAKB64.c2ln',
    'sb_publishable_',
    'sb_publishable_LEAKKEY\n',
    'sb_publishable_LEAKKEY\r\n',
    'sb_publishable_LEAK KEY',
    'sb_publishable_LEAK.KEY',
    'LEAKANON',
    anonJwt() + '\n',
    anonJwt() + ' ',
    ' ' + anonJwt(),
    anonJwt().replace('.', '+.'),
  ];

  for (const key of invalidKeys) {
    const env = validEnv();
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY = key;
    assert.throws(
      () => publicConfig(env),
      (error) => {
        assert.match(error.message, /NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY/);
        assert.ok(!error.message.includes('LEAK'), `error message leaked key material: ${error.message}`);
        assert.ok(!error.message.includes(key) || key === '', 'error message contains rejected key');
        return true;
      },
    );
  }
});
