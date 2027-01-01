import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';

const source = readFileSync(new URL('../changes/catalog.ts', import.meta.url), 'utf8');
const js = stripTypeScriptTypes(source, { mode: 'strip' });
const moduleUrl = `data:text/javascript;base64,${Buffer.from(js).toString('base64')}`;
const { parseCatalog, parseModelsToml } = await import(moduleUrl);

const GROUPS = ['OpenRouter', 'Anthropic', 'Google', 'OpenAI', 'Lokalny'];

test('returns null for unset or blank input', () => {
  for (const raw of [undefined, null, '', '   ', '\n\t\r ']) {
    assert.equal(parseCatalog(raw), null);
  }
});

test('parses CSV in order and keeps id labels and five groups', () => {
  const raw = [
    ' gpt-5.5 ',
    'ollama/SpeakLeash/bielik-11b-v2.3-instruct:Q4_K_M',
    'claude-opus-5-5',
    'openrouter/anthropic/claude-opus-5.5',
    'gemini-3.1-pro-preview',
  ].join(', ');

  assert.deepEqual(parseCatalog(raw), [
    { id: 'gpt-5.5', label: 'gpt-5.5', group: 'OpenAI' },
    {
      id: 'ollama/SpeakLeash/bielik-11b-v2.3-instruct:Q4_K_M',
      label: 'ollama/SpeakLeash/bielik-11b-v2.3-instruct:Q4_K_M',
      group: 'Lokalny',
    },
    { id: 'claude-opus-5-5', label: 'claude-opus-5-5', group: 'Anthropic' },
    {
      id: 'openrouter/anthropic/claude-opus-5.5',
      label: 'openrouter/anthropic/claude-opus-5.5',
      group: 'OpenRouter',
    },
    {
      id: 'gemini-3.1-pro-preview',
      label: 'gemini-3.1-pro-preview',
      group: 'Google',
    },
  ]);
});

test('accepts every supported prefix and colon tags', () => {
  const ids = [
    'claude-sonnet-5-5',
    'claude-sonnet-5-5:beta',
    'gemini-3-flash-preview',
    'gemini-3-flash-preview:preview',
    'gpt-5.4-mini',
    'gpt-5.4-mini:fast',
    'openrouter/google/gemini-3-flash-preview',
    'openrouter/anthropic/claude-sonnet-5.5:beta',
    'ollama/llama3.3:70b',
    'ollama/SpeakLeash/bielik-11b-v2.3-instruct:Q4_K_M',
  ];

  const result = parseCatalog(ids.join(','));
  assert.deepEqual(result.map((entry) => entry.id), ids);
  assert.equal(result.length, 10);
  assert.ok(result.every((entry) => entry.label === entry.id));
  assert.deepEqual(
    [...new Set(result.map((entry) => entry.group))].sort(),
    [...GROUPS].sort(),
  );
});

test('rejects duplicate ids, including after trimming', () => {
  for (const raw of [
    'gpt-5.5,gpt-5.5',
    'gpt-5.5, gpt-5.5',
    'claude-opus-5-5,gemini-3-flash-preview,claude-opus-5-5',
    'ollama/llama3.3:70b,ollama/llama3.3:70b',
  ]) {
    assert.throws(() => parseCatalog(raw), /PATRON_MODELS.*duplicate/i);
  }
});

test('rejects blank items', () => {
  for (const raw of [
    ',gpt-5.5',
    'gpt-5.5,',
    'gpt-5.5,,claude-sonnet-5-5',
    'gpt-5.5,   ,claude-sonnet-5-5',
    ',',
    ' , ',
  ]) {
    assert.throws(() => parseCatalog(raw), /PATRON_MODELS.*empty/i);
  }
});

test('requires a real vendor/model after openrouter/', () => {
  for (const id of [
    'openrouter/',
    'openrouter/anthropic',
    'openrouter/anthropic/',
    'openrouter//claude-opus-5.5',
    'openrouter/anthropic/claude-opus-5.5/extra',
    'openrouter/anthropic/:free',
    'openrouter/anthropic/claude-opus-5.5:',
    'openrouter/anthropic/claude-opus-5.5:free:extra',
    'openrouter/:vendor/model',
  ]) {
    assert.throws(() => parseCatalog(id), /PATRON_MODELS/);
  }
});

test('validates ollama model, optional namespace, and colon tag', () => {
  for (const id of [
    'ollama/',
    'ollama//model',
    'ollama/namespace/',
    'ollama/namespace/model/extra',
    'ollama/namespace/model:',
    'ollama/namespace/model:tag:extra',
    'ollama/namespace:tag/model',
    'ollama/:tag',
  ]) {
    assert.throws(() => parseCatalog(id), /PATRON_MODELS/);
  }
});

test('rejects traversal, query, HTML, and unsafe characters', () => {
  for (const id of [
    'openrouter/../anthropic/claude',
    'openrouter/anthropic/..',
    'openrouter/./anthropic/claude',
    'openrouter/%2e%2e/anthropic/claude',
    'openrouter/anthropic/claude..',
    'ollama/../..',
    'ollama/namespace/../../etc/passwd',
    'ollama\\namespace\\model',
    'openrouter/anthropic/claude?x=1',
    'openrouter/anthropic/claude#fragment',
    'openrouter/anthropic/claude&x=1',
    'gpt-5.5?x=1',
    'gpt-5.5\nLEAKNEWLINE',
    'gpt-5.5 LEAKSPACE',
    'claude-<script>alert(1)</script>',
    'gemini-3-flash<script>',
    'gpt-5.5"',
    "gpt-5.5'",
    'gpt-5.5;evil',
    'gpt-5.5=1',
    'https://openrouter.ai/anthropic/claude',
    'http://example.com/model',
    'data:text/plain,LEAKDATA',
    'sk-LEAKKEY',
    'Bearer LEAKKEY',
    'claude-',
    'gemini-',
    'gpt-',
  ]) {
    assert.throws(
      () => parseCatalog(id),
      (error) => {
        assert.match(error.message, /PATRON_MODELS/);
        assert.ok(!error.message.includes('LEAK'), `message leaked raw value: ${error.message}`);
        assert.ok(!error.message.includes(id), `message contains rejected id: ${error.message}`);
        return true;
      },
    );
  }
});

test('rejects unknown providers and ambiguous prefixes', () => {
  for (const id of [
    'mistral-medium-3-5',
    'qwen/qwen3.6-flash',
    'anthropic/claude-sonnet-5-5',
    'claude',
    'claudefoo',
    'gemini',
    'geminifoo',
    'gpt',
    'gptfoo',
    'openrouter',
    'ollama',
    'OpenRouter/anthropic/claude',
    'Claude-opus-5-5',
    'ollama-foo',
    'claude-opus-5-5/extra',
    'gemini-3-flash-preview/extra',
    'gpt-5.5/extra',
  ]) {
    assert.throws(
      () => parseCatalog(id),
      (error) => {
        assert.match(error.message, /PATRON_MODELS/);
        assert.ok(!error.message.includes(id), `message contains rejected id: ${error.message}`);
        return true;
      },
    );
  }
});

test('rejects non-string raw values without leaking them', () => {
  for (const raw of [42, true, {}, []]) {
    assert.throws(
      () => parseCatalog(raw),
      (error) => {
        assert.match(error.message, /PATRON_MODELS/);
        assert.ok(!error.message.includes('42'));
        return true;
      },
    );
  }
});

test('parseModelsToml supports comments, add/remove/comment/uncomment, and default_chat_model', () => {
  const toml = `
# Katalog modeli
default_chat_model = "openrouter/google/gemini-3-flash-preview" # inline comment

models = [
  # "ollama/SpeakLeash/bielik-11b-v2.3-instruct:Q4_K_M",
  "openrouter/google/gemini-3-flash-preview",
  "claude-sonnet-5-5", # komentarz
  "gpt-5.5",
]
`;
  const parsed = parseModelsToml(toml);
  assert.equal(parsed.defaultChatModel?.id, 'openrouter/google/gemini-3-flash-preview');
  assert.deepEqual(parsed.models.map(m => m.id), [
    'openrouter/google/gemini-3-flash-preview',
    'claude-sonnet-5-5',
    'gpt-5.5',
  ]);

  const commentedAll = parseModelsToml(`
# default_chat_model = "gpt-5.5"
models = [
  # "gpt-5.5",
]
`);
  assert.equal(commentedAll.models, null);
  assert.equal(commentedAll.defaultChatModel, undefined);

  assert.throws(() => parseModelsToml('unknown_key = "x"'), /PATRON_MODELS/);
  assert.throws(() => parseModelsToml('models = ["bad-provider-id"]'), /PATRON_MODELS/);
  assert.throws(() => parseModelsToml('default_chat_model = "bad-id"'), /PATRON_DEFAULT_MODEL/);
});

test('parser source has no runtime imports or environment access', () => {
  assert.doesNotMatch(js, /\bimport\b/);
  assert.doesNotMatch(js, /\bprocess\b/);
  assert.doesNotMatch(js, /\brequire\s*\(/);
  assert.doesNotMatch(js, /\bglobalThis\b/);
});
