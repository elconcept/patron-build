import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import fs, { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { stripTypeScriptTypes } from 'node:module';
import { tmpdir } from 'node:os';
import vm from 'node:vm';
import { join, resolve } from 'node:path';

function load(path, source = readFileSync(path, 'utf8')) {
  const script = stripTypeScriptTypes(source.replace(/^import .*$/gm, '').replace(/^export /gm, ''));
  return script;
}
const parser = load('changes/catalog.ts');
const patched = file => execFileSync('patch', ['-s', '-p1', '--batch', '-o', '-', file], {
  cwd: 'patron', encoding:'utf8',
  input:readFileSync(resolve('changes/models.patch'), 'utf8').split(/(?=^diff --git )/m).find(c => c.startsWith('diff --git a/' + file + ' ')),
});
const backend = load('', patched('backend/src/lib/llm/models.ts'));
const picker = patched('frontend/src/app/components/assistant/ModelToggle.tsx');
const frontend = load('', picker.slice(picker.indexOf('export type ModelGroup'), picker.indexOf('const GROUP_ORDER')));
const selection = load('', patched('frontend/src/app/hooks/useSelectedModel.ts'));
function pair(raw, chat, saved = null) {
  const context = {process:{env:{PATRON_MODELS:raw,PATRON_DEFAULT_MODEL:chat}}};
  const b = vm.runInNewContext(parser + backend + '\n({resolveModel, providerForModel, DEFAULT_MAIN_MODEL, DEFAULT_TABULAR_MODEL, DEFAULT_TITLE_MODEL})', context);
  const f = vm.runInNewContext(parser + frontend + selection + '\napplyModelCatalog(raw,chat);({readSelectedModel,MODELS,dozwolonyModel,DEFAULT_MODEL_ID,applyModelCatalog,useModelOptions,subscribe})',
    {raw,chat,window:{localStorage:{getItem: () => saved}}, useSyncExternalStore: (_, get) => get()});
  return {b,f};
}

test('no env means native aliases, defaults, old selector, and unknown model fallback', () => {
  const {b, f} = pair(undefined);
  assert.equal(f.DEFAULT_MODEL_ID, b.DEFAULT_MAIN_MODEL);
  assert.equal(f.MODELS.length, 12);
  for (const {id} of f.MODELS) assert.equal(b.resolveModel(id, 'fallback'), id);
  assert.equal(b.resolveModel('invalid', 'fallback'), 'fallback');
  assert.equal(f.dozwolonyModel('claude-opus-4-8'), b.resolveModel('claude-opus-4-8','fallback'));
});

test('a cloud catalog hides only the automatic local option and preserves saved choices', () => {
  const bielik = 'ollama/SpeakLeash/bielik-11b-v2.3-instruct:Q4_K_M';
  const csv = 'gpt-one,claude-two,gemini-three,openrouter/vendor/model';
  const ids = f => Array.from(f.useModelOptions(), m => m.id);
  const {b, f} = pair(csv, 'gpt-one', bielik);
  assert.deepEqual(ids(f), csv.split(','));
  assert.equal(f.readSelectedModel(), bielik);
  assert.equal(b.resolveModel(bielik, 'fallback'), bielik);
  assert.equal(f.dozwolonyModel('claude-opus-4-8'), b.resolveModel('claude-opus-4-8', 'fallback'));
  f.applyModelCatalog(csv);
  assert.deepEqual(ids(f), [...csv.split(','), f.DEFAULT_MODEL_ID]);
  for (const raw of [undefined, '', '  ']) {
    f.applyModelCatalog(raw);
    assert.deepEqual(ids(f), ids(pair().f));
    assert.ok(ids(f).includes(bielik));
  }
  f.applyModelCatalog(csv, 'ollama/local:7b');
  assert.deepEqual(ids(f), [...csv.split(','), 'ollama/local:7b']);
  f.applyModelCatalog(csv, bielik);
  assert.deepEqual(ids(f), [...csv.split(','), bielik]);
  f.applyModelCatalog(csv + ',' + bielik, 'gpt-one');
  assert.deepEqual(ids(f), [...csv.split(','), bielik]);
  f.applyModelCatalog(csv, 'gpt-one');
  assert.deepEqual(ids(f), csv.split(','));
  assert.equal(f.readSelectedModel(), bielik);
});

test('same catalog in browser and backend, without changing provider decisions', () => {
  const ids = ['gpt-dev','ollama/test:4b','gemini-dev','claude-dev','openrouter/vendor/model'];
  const {b, f} = pair(ids.join(','));
  assert.deepEqual(Array.from(f.useModelOptions().slice(0, ids.length), m => m.id), ids);
  assert.equal(f.useModelOptions().filter(m => m.group === 'Lokalny').length, 2);
  assert.equal(f.dozwolonyModel(f.DEFAULT_MODEL_ID), f.DEFAULT_MODEL_ID);
  for (const id of ids) {
    assert.equal(b.resolveModel(id, 'fallback'), id);
    assert.equal(f.dozwolonyModel(id), id);
  }
  for (const [id, provider] of [[ids[0],'openai'], [ids[2],'gemini'], [ids[3],'claude'], [ids[4],'openrouter']]) {
    assert.equal(b.providerForModel(id), provider);
  }
  assert.equal(b.DEFAULT_MAIN_MODEL, f.DEFAULT_MODEL_ID);
  assert.equal(f.DEFAULT_MODEL_ID, pair().f.DEFAULT_MODEL_ID);
  // A saved choice cannot silently move to a different provider when hidden.
  assert.equal(f.useModelOptions().some(x => x.id === 'gpt-5.5'), false);
  assert.equal(f.dozwolonyModel('gpt-5.5'), 'gpt-5.5');
  assert.equal(f.dozwolonyModel('claude-opus-4-8'), b.resolveModel('claude-opus-4-8','fallback'));
  f.applyModelCatalog(undefined);
  assert.equal(f.dozwolonyModel('gpt-dev'), null);
  assert.equal(f.dozwolonyModel('gpt-5.5'), 'gpt-5.5');
  assert.equal(b.DEFAULT_TABULAR_MODEL, pair().b.DEFAULT_TABULAR_MODEL);
  assert.equal(b.DEFAULT_TITLE_MODEL, pair().b.DEFAULT_TITLE_MODEL);
  assert.equal(f.dozwolonyModel('gpt-hidden'), null);
  assert.throws(() => pair('gpt-ok,unknown'));
  assert.throws(() => pair('gpt-ok,<script>'));
});

test('both React menus observe an immutable snapshot, refreshed outside state updaters', () => {
  const {f} = pair();
  const first = f.useModelOptions();
  let notified = 0;
  const unsubscribe = f.subscribe(() => ++notified);
  f.applyModelCatalog('gpt-extra');
  const next = f.useModelOptions();
  assert.notEqual(first, next);
  assert.equal(first.some(m => m.id === 'gpt-extra'), false);
  assert.equal(next.some(m => m.id === 'gpt-extra'), true);
  assert.equal(f.MODELS.some(m => m.id === 'gpt-extra' && m.group === 'OpenAI'), true);
  f.applyModelCatalog('gpt-extra');
  assert.equal(next, f.useModelOptions());
  assert.equal(notified, 1);
  unsubscribe();
  f.applyModelCatalog('gemini-new');
  assert.equal(notified, 1);
  assert.equal(f.dozwolonyModel('gpt-extra'), null);
  const account = patched('frontend/src/app/(pages)/account/models/page.tsx');
  assert.match(account, /useModelOptions\(\)/);
  assert.match(picker, /const options = useModelOptions\(\)/);
  const profile = patched('frontend/src/contexts/UserProfileContext.tsx');
  assert.match(profile, /await getUserProfile\(\);\s+applyModelCatalog\(profileData\.modelCatalog, profileData\.defaultChatModel\)/);
});

test('chat default is explicit, never the first ID, and never overrides a saved choice or helper tiers', () => {
  const csv = 'gpt-first,gemini-second';
  const native = pair();
  for (const chat of ['', ' ', undefined]) {
    const {b, f} = pair(csv,chat);
    assert.equal(b.DEFAULT_MAIN_MODEL,native.b.DEFAULT_MAIN_MODEL);
    assert.equal(f.readSelectedModel(),native.f.DEFAULT_MODEL_ID);
  }
  for (const chat of ['gemini-second','ollama/local:7b','claude-explicit','openrouter/vendor/model']) {
    for (const raw of [undefined, csv]) {
      const {b, f} = pair(raw,chat);
      assert.equal(b.DEFAULT_MAIN_MODEL,chat);
      assert.equal(b.resolveModel(chat,'fallback'),chat);
      assert.equal(f.readSelectedModel(),chat);
      assert.ok(f.useModelOptions().some(m => m.id === chat));
      assert.equal(pair(raw, chat, 'gpt-5.5').f.readSelectedModel(),'gpt-5.5');
      assert.equal(b.DEFAULT_TITLE_MODEL,native.b.DEFAULT_TITLE_MODEL);
      assert.equal(b.DEFAULT_TABULAR_MODEL,native.b.DEFAULT_TABULAR_MODEL);
      f.applyModelCatalog(raw);
      assert.equal(f.readSelectedModel(),native.f.DEFAULT_MODEL_ID);
    }
  }
  for (const value of ['invalid','gpt-ok,gpt-other','gemini-error?key=private']) {
    assert.throws(() => pair(csv,value), /PATRON_DEFAULT_MODEL/);
  }
});

test('PATRON_MODELS_FILE loads TOML, reflects edits dynamically, and yields to explicit env vars', t => {
  const dir = mkdtempSync(join(tmpdir(), 'patron-toml-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const tomlPath = join(dir, 'models.toml');
  writeFileSync(tomlPath, [
    '# Patron models',
    'default_chat_model = "openrouter/anthropic/claude-sonnet-5.5"',
    'models = [',
    '  "openrouter/anthropic/claude-sonnet-5.5",',
    '  # "gpt-5.4-mini",',
    '  "gpt-6.3-astra",',
    ']',
    '',
  ].join('\n'));

  const runBackend = (env) => vm.runInNewContext(
    parser + backend + '\n({resolveModel, DEFAULT_MAIN_MODEL, getRuntimeModels, getChatDefault})',
    { fs, console, process: { env } },
  );

  // 1. Reads TOML when env overrides are unset.
  const b1 = runBackend({ PATRON_MODELS_FILE: tomlPath });
  assert.deepEqual(Array.from(b1.getRuntimeModels(), m => m.id), [
    'openrouter/anthropic/claude-sonnet-5.5',
    'gpt-6.3-astra',
  ]);
  assert.equal(b1.getChatDefault()?.id, 'openrouter/anthropic/claude-sonnet-5.5');
  assert.equal(b1.DEFAULT_MAIN_MODEL, 'openrouter/anthropic/claude-sonnet-5.5');
  assert.equal(b1.resolveModel('gpt-6.3-astra', 'fallback'), 'gpt-6.3-astra');

  // 2. Dynamic edit (uncomment + add new custom model) is picked up without restart.
  writeFileSync(tomlPath, [
    'default_chat_model = "openrouter/openrouter/free"',
    'models = [',
    '  "openrouter/openrouter/free",',
    '  "gpt-5.4-mini",',
    '  "claude-custom-9",',
    ']',
    '',
  ].join('\n'));
  assert.deepEqual(Array.from(b1.getRuntimeModels(), m => m.id), [
    'openrouter/openrouter/free',
    'gpt-5.4-mini',
    'claude-custom-9',
  ]);
  assert.equal(b1.getChatDefault()?.id, 'openrouter/openrouter/free');
  assert.equal(b1.resolveModel('claude-custom-9', 'fallback'), 'claude-custom-9');

  // 3. Explicit PATRON_MODELS / PATRON_DEFAULT_MODEL override TOML.
  const b2 = runBackend({
    PATRON_MODELS_FILE: tomlPath,
    PATRON_MODELS: 'gpt-override',
    PATRON_DEFAULT_MODEL: 'gpt-override',
  });
  assert.deepEqual(Array.from(b2.getRuntimeModels(), m => m.id), ['gpt-override']);
  assert.equal(b2.getChatDefault()?.id, 'gpt-override');

  // 4. Missing TOML file falls back safely to upstream defaults.
  const b3 = runBackend({ PATRON_MODELS_FILE: join(dir, 'missing.toml') });
  assert.equal(b3.getRuntimeModels(), null);
  assert.equal(b3.getChatDefault(), undefined);
});
