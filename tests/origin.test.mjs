import { test } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { browserNetwork, origins } from './e2e/origin.mjs';

const loopback = (port = '8800') => 'http://127.0.0.1:' + port;

const valid = (overrides = {}) => ({
  FRONTEND_URL: loopback('3100'),
  NEXT_PUBLIC_SUPABASE_URL: loopback(),
  NEXT_PUBLIC_API_BASE_URL: loopback() + '/backend',
  ...overrides,
});

const rejected = (config, stage) => {
  assert.throws(() => origins(config), stage + ': expected origins() to reject');
};

test('returns default ui, gateway and services', () => {
  const result = origins(valid());

  assert.deepEqual(Object.keys(result).sort(), ['gateway', 'services', 'ui']);
  assert.deepEqual(result, {
    ui: 'http://127.0.0.1:3100',
    services: 'http://127.0.0.1:8800',
    gateway: 'http://127.0.0.1:8800',
  });
});

test('ui equals FRONTEND_URL exactly and follows FRONTEND_PORT as a string', () => {
  const result = origins(valid({
    FRONTEND_PORT: '3210',
    FRONTEND_URL: 'http://127.0.0.1:3210',
  }));

  assert.equal(result.ui, 'http://127.0.0.1:3210');
  assert.equal(result.gateway, 'http://127.0.0.1:8800');
  assert.equal(result.services, 'http://127.0.0.1:8800');
});

test('gateway and services follow SUPABASE_PORT as a string', () => {
  const result = origins(valid({
    SUPABASE_PORT: '8900',
    NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:8900',
    NEXT_PUBLIC_API_BASE_URL: 'http://127.0.0.1:8900/backend',
  }));

  assert.equal(result.gateway, 'http://127.0.0.1:8900');
  assert.equal(result.services, 'http://127.0.0.1:8900');
  assert.equal(result.ui, 'http://127.0.0.1:3100');
});

test('accepts canonical HTTPS DNS origin for services', () => {
  const result = origins(valid({
    NEXT_PUBLIC_SUPABASE_URL: 'https://auth.example.invalid',
    NEXT_PUBLIC_API_BASE_URL: 'https://auth.example.invalid/backend',
  }));

  assert.equal(result.ui, 'http://127.0.0.1:3100');
  assert.equal(result.services, 'https://auth.example.invalid');
  assert.equal(result.gateway, 'http://127.0.0.1:8800');
});

test('requires NEXT_PUBLIC_API_BASE_URL to equal services plus /backend', () => {
  rejected(valid({NEXT_PUBLIC_API_BASE_URL: 'http://127.0.0.1:8800/api'}), 'api base path mismatch');
  rejected(valid({
    NEXT_PUBLIC_SUPABASE_URL: 'https://auth.example.invalid',
    NEXT_PUBLIC_API_BASE_URL: 'https://auth.example.invalid/api',
  }), 'https api base path mismatch');
  rejected(valid({
    NEXT_PUBLIC_SUPABASE_URL: 'https://auth.example.invalid',
    NEXT_PUBLIC_API_BASE_URL: 'https://auth.example.invalid/backend/',
  }), 'https api base trailing slash mismatch');
});

test('rejects HTTP remote services and services other than gateway', () => {
  for (const services of [
    'http://auth.example.invalid',
    'http://127.0.0.1:3210',
  ]) {
    rejected(valid({
      NEXT_PUBLIC_SUPABASE_URL: services,
      NEXT_PUBLIC_API_BASE_URL: services + '/backend',
    }), 'HTTP services ' + services);
  }
});

test('rejects external UI origin', () => {
  rejected(valid({FRONTEND_URL: 'https://evil.example.invalid'}), 'external HTTPS UI');
  rejected(valid({FRONTEND_URL: 'http://127.0.0.1:3210'}), 'FRONTEND_URL mismatch');
});

test('rejects host resolver rule injection in services hostname', () => {
  for (const services of [
    'https://auth.example.invalid,127.0.0.1',
    'https://evil host.example.invalid',
    'https://auth\texample.invalid',
    'https://*.example.invalid',
  ]) {
    rejected(valid({
      NEXT_PUBLIC_SUPABASE_URL: services,
      NEXT_PUBLIC_API_BASE_URL: services + '/backend',
    }), 'injection hostname ' + JSON.stringify(services));
  }
});

test('rejects services with credentials', () => {
  for (const services of [
    'https://user:pass@auth.example.invalid',
    'https://user@auth.example.invalid',
    'https://:pass@auth.example.invalid',
  ]) {
    rejected(valid({
      NEXT_PUBLIC_SUPABASE_URL: services,
      NEXT_PUBLIC_API_BASE_URL: services + '/backend',
    }), 'credentials ' + JSON.stringify(services));
  }
});

test('rejects trailing slash and URL fragment in services', () => {
  rejected(valid({
    NEXT_PUBLIC_SUPABASE_URL: 'https://auth.example.invalid/',
    NEXT_PUBLIC_API_BASE_URL: 'https://auth.example.invalid//backend',
  }), 'trailing slash');
  rejected(valid({
    NEXT_PUBLIC_SUPABASE_URL: 'https://auth.example.invalid#fragment',
    NEXT_PUBLIC_API_BASE_URL: 'https://auth.example.invalid#fragment/backend',
  }), 'fragment');
});

test('rejects local IP over HTTPS for services', () => {
  for (const services of [
    'https://127.0.0.1',
    'https://127.0.0.1:8443',
    'https://[::1]',
  ]) {
    rejected(valid({
      NEXT_PUBLIC_SUPABASE_URL: services,
      NEXT_PUBLIC_API_BASE_URL: services + '/backend',
    }), 'local IP ' + services);
  }
});

test('rejects malformed ports', () => {
  rejected(valid({SUPABASE_PORT: 'abc'}), 'malformed SUPABASE_PORT');
  rejected(valid({FRONTEND_PORT: 'abc'}), 'malformed FRONTEND_PORT');
  rejected(valid({
    NEXT_PUBLIC_SUPABASE_URL: 'https://auth.example.invalid:abc',
    NEXT_PUBLIC_API_BASE_URL: 'https://auth.example.invalid:abc/backend',
  }), 'malformed HTTPS port');
  rejected(valid({
    NEXT_PUBLIC_SUPABASE_URL: 'https://auth.example.invalid:99999',
    NEXT_PUBLIC_API_BASE_URL: 'https://auth.example.invalid:99999/backend',
  }), 'out of range HTTPS port');
});

test('browser HTTPS proxy has a fresh key, rejects other destinations and releases its port', async () => {
  const config = valid({
    NEXT_PUBLIC_SUPABASE_URL: 'https://auth.example.invalid',
    NEXT_PUBLIC_API_BASE_URL: 'https://auth.example.invalid/backend',
  });
  const denied = server => new Promise((resolve,reject) => {
    const req = request(server,{method:'CONNECT',path:'other.example.invalid:443'});
    req.once('connect',(res,socket) => { socket.destroy(); resolve(res.statusCode); });
    req.once('error',reject);
    req.end();
  });
  const pins = new Set();
  for (let n=0;n<2;n++) {
    const {options,close} = await browserNetwork(config);
    try {
      const pin = options.args.find(arg => arg.startsWith('--ignore-certificate-errors-spki-list='));
      assert.match(pin,/=[A-Za-z0-9+/]{43}=$/);
      assert.ok(!options.args.includes('--ignore-certificate-errors'));
      pins.add(pin);
      assert.equal(await denied(options.proxy.server),403);
    } finally { await close(); }
    await assert.rejects(denied(options.proxy.server),{code:'ECONNREFUSED'});
  }
  assert.equal(pins.size,2);
});
