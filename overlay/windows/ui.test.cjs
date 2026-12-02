'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { models, aliases, helperModel, defaultModel } = require('./catalog.cjs');
const { isPicker, patchBuiltUi } = require('./ui.cjs');
const fixture = version => fs.readFileSync(path.join(__dirname, `fixtures/picker-${version}.txt`), 'utf8');

for (const version of ['1.4.0', '58245a48']) {
  test(`desktop picker ${version} converges on the shared picker, default and stored aliases`, () => {
    const before = fixture(version) + 'const imported={a:u};function visible(e){return u.filter(t=>t.group===e)}function selected(j){return u.find(e=>e.id===j)?.label}function available(e,n){let s=imported.a.find(t=>t.id===e);if(!s)return!1;if("Lokalny"===s.group)return!0;return n;}', after = patchBuiltUi(before);
    assert.ok(isPicker(before)); assert.ok(isPicker(after));
    const view = Function(after + ';return { choices:u, main:p, resolve:h, visible, available, selected };')();
    const option = ({ id, label, group }) => ({ id, label, group });
    assert.deepEqual(view.choices, models.map(option));
    for (const group of new Set(models.map(m => m.group))) {
      assert.deepEqual(view.visible(group), models.filter(m => m.picker && m.group === group).map(option));
    }
    assert.equal(view.main, defaultModel);
    for (const [id, target] of Object.entries(aliases)) assert.equal(view.resolve(id), target, id);
    assert.equal(view.resolve(helperModel), helperModel);
    assert.equal(view.resolve('ollama/local'), 'ollama/local');
    assert.equal(view.available('ollama/local', false), true);
    assert.equal(view.selected('ollama/local'), 'ollama/local');
    assert.equal(view.resolve('not-a-model'), null);
    assert.equal(patchBuiltUi(after), after);
  });
}

test('tabular defaults migrate from pristine and previous overlay without relabeling other strings', () => {
  for (const old of ['gemini-3-flash-preview', 'gemini-4-hydrogen']) {
    assert.equal(patchBuiltUi(`p.tabularModel??"${old}";({tabularModel:"${old}",other:"${old}"})`),
      `p.tabularModel??"${helperModel}";({tabularModel:"${helperModel}",other:"${old}"})`);
  }
});

test('unknown picker drift fails preflight and unrelated compiled modules pass through', () => {
  assert.throws(() => patchBuiltUi(fixture('1.4.0').replace('gpt-5.4-mini', 'future-choice')), /incompatible/i);
  assert.equal(patchBuiltUi('const futureUpstreamFeature = true;'), 'const futureUpstreamFeature = true;');
});

test('compiled title hint comes from configured locale text without replacing unrelated UI strings', () => {
  const hints = { 'Old hint': 'Current hint' };
  assert.equal(patchBuiltUi('({keysTitleGenHint:"Old hint",other:"Old hint"})', hints), '({keysTitleGenHint:"Current hint",other:"Old hint"})');
});

test('account settings display a saved local tabular model by its own name', () => {
  const chunk = 'function label(id){let row=m.a.find(b=>b.id===id);return row?.label??t("models.selectModel")}';
  const patched = patchBuiltUi(chunk), label = Function('m', 't', patched + ';return label;')({ a: [] }, () => 'select');
  assert.equal(label('ollama/local'), 'ollama/local'); assert.equal(label('unknown'), 'select');
  assert.equal(patchBuiltUi(patched), patched);
});

test('project messages display their own backend error without changing unrelated error props', () => {
  const source = '({isError:!!m.error,annotations:m.annotations,mcpCitations:m.mcpCitations})';
  const patched = patchBuiltUi(source);
  const message = { error: 'Synthetic provider failure', annotations: ['annotation'], mcpCitations: ['citation'] };
  const props = Function('m', 'return ' + patched)(message);
  assert.equal(props.errorMessage, message.error);
  assert.equal(props.isError, true);
  assert.deepEqual(props.annotations, ['annotation']);
  assert.deepEqual(props.mcpCitations, ['citation']);
  assert.equal(patchBuiltUi(patched), patched);
  const unrelated = '({isError:!!m.error,annotations:other.annotations,mcpCitations:m.mcpCitations})';
  assert.equal(patchBuiltUi(unrelated), unrelated);
});

test('current main picker upgrades to five logical choices, correct key groups and stable local preferences', () => {
  const before = fixture('7660b8f6'), after = patchBuiltUi(before);
  const view = Function(after + ';return { choices:u, main:p, resolve:h, visible, available, selected, groups, family };')();
  assert.equal(view.main, 'auto/subscription');
  assert.deepEqual(view.groups.flatMap(group => view.visible(group).map(row => row.label)), ['Automatyczny (abonamenty)', 'GPT', 'Claude', 'Gemini', 'OpenLLM']);
  assert.equal(view.resolve('patron-gpt-deep'), 'auto/gpt');
  assert.equal(view.resolve('patron-gemini'), 'auto/gemini');
  assert.equal(view.resolve('patron-helper'), 'auto/best-free');
  for (const model of models) assert.equal(view.family(model.group), model.provider);
  assert.equal(view.resolve('ollama/local'), 'ollama/local');
  assert.equal(view.selected('ollama/local'), 'ollama/local');
  assert.equal(patchBuiltUi(after), after);
});
