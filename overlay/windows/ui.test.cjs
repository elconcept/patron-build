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
