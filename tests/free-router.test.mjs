import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assertFreeCatalog, freeRequest } from '../runtime/free-router.mjs';

const FREE = { id: 'openrouter/free', pricing: { prompt: '0', completion: '0' } };
const ZERO_PRICE = { max_price: { prompt: 0, completion: 0 } };
const TOOL = { type: 'function', function: { name: 'lookup', description: 'Syntetyczne narzedzie', parameters: { type: 'object', properties: { q: { type: 'string' } }, required: ['q'] } } };
const MESSAGES = [
  { role: 'system', content: 'Syntetyczny system' },
  { role: 'user', content: 'Syntetyczne pytanie' },
  { role: 'assistant', content: null, tool_calls: [{ id: 'call_1', type: 'function', function: { name: 'lookup', arguments: '{}' } }] },
  { role: 'tool', tool_call_id: 'call_1', content: '{"ok":true}' },
];
const body = (overrides = {}) => ({ model: 'openrouter/free', messages: MESSAGES, tools: [TOOL], stream: true, max_tokens: 8192, usage: { include: true }, ...overrides });

test('assertFreeCatalog akceptuje openrouter/free i odrzuca brak, duplikat, brak stawki, nieznana lub dodatnia cene', () => {
  assert.doesNotThrow(() => assertFreeCatalog({ data: [FREE] }));
  const bad = [
    undefined, {}, { data: [] }, { data: [{ id: 'inny/model', pricing: { prompt: '0', completion: '0' } }] },
    { data: [FREE, FREE] }, { data: [{ id: 'openrouter/free' }] },
    { data: [{ ...FREE, pricing: { prompt: '0' } }] },
    { data: [{ ...FREE, pricing: { prompt: 'free', completion: '0' } }] },
    { data: [{ ...FREE, pricing: { prompt: 'NaN', completion: '0' } }] },
    { data: [{ ...FREE, pricing: { prompt: '0.000001', completion: '0' } }] },
    { data: [{ ...FREE, pricing: { prompt: '0', completion: '0.000001' } }] },
  ];
  for (const catalog of bad) assert.throws(() => assertFreeCatalog(catalog));
});

test('freeRequest zachowuje ksztalt buildChatBody, wymusza openrouter/free i zerowy max_price', () => {
  const input = body();
  const out = freeRequest(input);
  assert.deepEqual(out, { ...body(), provider: ZERO_PRICE });
  assert.deepEqual(input, body());
});

test('freeRequest dopuszcza brak tools, stream false i zachowuje max_tokens oraz usage.include', () => {
  const out = freeRequest(body({ tools: undefined, stream: false, max_tokens: 512 }));
  assert.equal(out.model, 'openrouter/free');
  assert.equal(out.tools, undefined);
  assert.equal(out.stream, false);
  assert.equal(out.max_tokens, 512);
  assert.deepEqual(out.usage, { include: true });
  assert.deepEqual(out.provider, ZERO_PRICE);
});

test('freeRequest remapuje wylacznie literalne google/gemini-3-flash-preview', () => {
  for (const model of ['google/gemini-3-flash-preview', 'openrouter/free']) {
    const input = body({ model });
    const out = freeRequest(input);
    assert.equal(out.model, 'openrouter/free');
    assert.deepEqual(out.provider, ZERO_PRICE);
    assert.equal(input.model, model);
  }
});

test('freeRequest odrzuca obcy model, provider, models, plugins, URL, web_search_options i pola platne', () => {
  const bad = [
    body({ model: 'openrouter/google/gemini-3-flash-preview' }), body({ model: 'anthropic/claude-sonnet-5-5' }),
    body({ model: 'openrouter/free ' }), body({ model: 'Google/gemini-3-flash-preview' }),
    body({ provider: ZERO_PRICE }), body({ models: ['openrouter/free'] }), body({ plugins: [{ id: 'web' }] }),
    body({ url: 'https://example.invalid/v1/chat/completions' }), body({ base_url: 'https://example.invalid/v1' }),
    body({ baseUrl: 'https://example.invalid/v1' }), body({ endpoint: 'https://example.invalid/v1/chat/completions' }),
    body({ web_search_options: {} }), body({ modalities: ['text', 'image'] }),
    body({ image_config: { aspect_ratio: '1:1' } }), body({ transforms: ['middle-out'] }),
    body({ route: 'fallback' }), body({ preset: 'paid' }),
  ];
  for (const req of bad) assert.throws(() => freeRequest(req));
});

test('freeRequest odrzuca tools niebędące function, także w zestawie mieszanym', () => {
  const bad = [
    body({ tools: [{ type: 'web_search' }] }),
    body({ tools: [TOOL, { type: 'web_search' }] }),
    body({ tools: [{ function: TOOL.function }] }),
  ];
  for (const req of bad) assert.throws(() => freeRequest(req));
  assert.deepEqual(freeRequest(body()).tools, [TOOL]);
});

test('freeRequest odrzuca obrazy w wiadomosciach', () => {
  for (const content of [
    [{ type: 'text', text: 'x' }, { type: 'image_url', image_url: { url: 'data:image/png;base64,AA==' } }],
    [{ type: 'input_image', image_url: 'https://example.invalid/image.png' }],
  ]) {
    assert.throws(() => freeRequest(body({ messages: [{ role: 'user', content }] })));
  }
});

import { once } from 'node:events';
import { freeRouter } from '../runtime/free-router.mjs';

test('only authenticated E2E calls reach the fixed API without redirects or caller headers', async t => {
  const calls = [];
  const key = 'sk-or-synthetic';
  const token = 'a'.repeat(64);
  const request = async (url, options) => {
    calls.push({url, options});
    if (url.endsWith('/models')) return Response.json({data: [FREE]});
    if (calls.length === 2) return Response.redirect('https://unrelated.invalid');
    return new Response('data: [DONE]\n\n');
  };
  await assert.rejects(freeRouter({ token, request }));
  await assert.rejects(freeRouter({ key, request }));
  assert.equal(calls.length, 0);
  const srv = await freeRouter({ key, token, request });
  t.after(() => srv.close());
  srv.listen(0, '127.0.0.1');
  await once(srv, 'listening');
  const base = 'http://127.0.0.1:' + srv.address().port;
  const post = (data, path = '/v1/chat/completions', auth = token) =>
    fetch(base + path, { method:'POST', headers:{authorization:'Bearer ' + auth,'x-forwarded-host':'unrelated.invalid'},
      body: JSON.stringify(data)});
  assert.equal((await post(body(), undefined, 'other')).status, 401);
  assert.equal((await post(body(), '/v1/credits')).status, 404);
  assert.equal((await post(body({ plugins: [{ id:'web' }] }))).status, 400);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://openrouter.ai/api/v1/models');
  assert.equal(calls[0].options.headers, undefined);
  const redirected = await post(body());
  assert.equal(redirected.status, 502);
  assert.equal(redirected.headers.has('location'), false);
  assert.equal(await (await post(body())).text(), 'data: [DONE]\n\n');
  assert.equal(calls.length, 3);
  for (const {url,options} of calls.slice(1)) {
    assert.equal(url, 'https://openrouter.ai/api/v1/chat/completions');
    assert.equal(options.redirect, 'error');
    assert.deepEqual(options.headers, {authorization:'Bearer ' + key, 'content-type':'application/json'});
    assert.equal(JSON.parse(options.body).model, FREE.id);
  }
});
