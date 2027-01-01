import test from 'node:test';
import assert from 'node:assert/strict';
import { approvalFor, setupConnectors } from '../runtime/connectors.mjs';

const eu = 'eu-sparql', rep = 'repertorium';
const pins = {
  [eu]: {
    hash: '7787f32939ad80e7062b563fd0f9a33f3a708f28d332f9c5e50b9f9a7431115c',
    origin: '00bda6adb12a7da286e6fcbae8af6d1d04c345705c4a7815e094734c6a9d641e',
  },
  [rep]: {
    hash: 'e35976abccced9287a7a11526736912c6d5f7619eac47cc8f9c8481734547660',
    origin: '4db33b1a6d83d33406d778926bc141b7bb5efbfa72578e0628a90057c043b98a',
  },
};
const fields = {
  search_gdprhub: 'license',
  search_law: 'source_rank, koperty, amending_act, jezyki_w_korpusie, other_articles, article, article_changes, eu_acts_cited, eu_acts_implemented, pending_bills, sn_legal_questions',
  get_document: 'eu_acts_cited, eu_acts_implemented, echr_polish_translations, echr_cases_cited',
  get_citations: 'zywotnosc, data',
  trace_eu_origin: 'notification',
  what_is_missing: 'do',
  verify_citations: 'possible_typo_of, znaczy',
};
function state(name, changes = {}) {
  const tools = name === eu ? ['search_gdprhub'] :
    ['search_law','get_document','get_citations','trace_eu_origin','what_is_missing','verify_citations'];
  const findings = tools.map(tool => ({
    detector: 'tool-poisoning', severity: 'medium',
    message: `Opis narzedzia '${tool}' wspomina o polach spoza inputSchema: ${fields[tool]}. Mozliwa niezgodnosc kontraktu.`,
  }));
  if (name === rep) findings.push({detector:'typosquat',severity:'medium',
    message:"Konektor 'repertorium' nie znajduje sie na liscie zatwierdzonych (najblizszy: 'de-eli', dist=8). 3rd-party - czeka na zatwierdzenie Operatora (gatewayApproval, ADR-0158)."});
  if (changes.approval !== 'approved') findings.unshift({detector:'drift', severity:'low',
    message:`Pierwszy load konektora '${name}' - hash baseline zostal ustalony (informational).`});
  return { ...pins[name], gatewayAction:'human_review', approval:'missing',
    unknownThirdPartyOnly:false, findings, ...changes };
}

test(eu + ' returns only the reviewed hash and origin and accepts a subsequent restart', () => {
  assert.deepEqual(approvalFor(eu, state(eu)), pins[eu]);
  assert.equal(approvalFor(eu, state(eu,{approval:'approved'})), null);
});
test(eu + ' refuses denied, drifted, unscanned, hazardous or unknown findings', () => {
  for (const change of [
    {gatewayAction:'denied'}, {gatewayAction:'audit'}, {approval:'hash_mismatch'},
    {approval:'not_overridable'}, {hash:'a'.repeat(64)}, {origin:'0'.repeat(64)},
    {hash:pins[eu].hash.toUpperCase()}, {unknownThirdPartyOnly:true},
    {findings:[null]}, {findings:null}, {findings:[]},
    ...['high','critical','medium','low'].map(severity => ({
      findings: [...state(eu).findings, {detector:'hidden-instructions', severity}],
    })),
  ]) assert.throws(() => approvalFor(eu, state(eu, change)));
  const wrong = state(eu);
  wrong.findings[1].message = wrong.findings[1].message.replace('inputSchema: ', 'inputSchema: other, ');
  assert.throws(() => approvalFor(eu, wrong));
  for (const missing of [undefined, null, {}, {code:'not_scanned'}]) {
    assert.throws(() => approvalFor(eu, missing));
  }
});

test(rep + ' approves official Repertorium across tool-definition hash changes and accepts restart', () => {
  assert.deepEqual(approvalFor(rep, state(rep)), pins[rep]);
  const updatedHash = 'b'.repeat(64);
  assert.deepEqual(
    approvalFor(rep, state(rep, { hash: updatedHash, approval: 'hash_mismatch', findings: [] })),
    { hash: updatedHash, origin: pins[rep].origin },
  );
  assert.equal(approvalFor(rep, state(rep, { approval: 'approved' })), null);
});

test(rep + ' still refuses denied, foreign origin, invalid hash or unscanned states', () => {
  for (const change of [
    {gatewayAction:'denied'}, {gatewayAction:'audit'}, {approval:'not_overridable'},
    {origin:'0'.repeat(64)}, {hash:'not-hex'}, {hash:pins[rep].hash.toUpperCase()},
    {findings:null},
  ]) assert.throws(() => approvalFor(rep, state(rep, change)));
  for (const missing of [undefined, null, {}, {code:'not_scanned'}]) {
    assert.throws(() => approvalFor(rep, missing));
  }
});

test('no other server can borrow an approval', () => {
  for (const name of ['saos','__proto__','constructor','Repertorium']) {
    assert.throws(() => approvalFor(name, state(eu)));
  }
  assert.throws(() => approvalFor(eu, state(rep)));
});

test('native activation, two approvals, restarts and idempotent second start', async () => {
  let enabled = false, restarts = 0;
  const approved = new Set();
  const api = async (path, body) => {
    if (path === '/connectors') return {connectors:enabled ? [{name:rep, enabled, chatTools:true}] : []};
    const [, , name, op] = path.split('/');
    if (op === 'chat') {
      assert.equal(enabled,false);
      assert.equal(name,rep);
      assert.deepEqual(body,{enabled:true});
      enabled = true;
      return {enabled, restartRequired:true};
    }
    if (op === 'gateway') {
      assert.ok(restarts >= 1);
      return state(name, {approval:approved.has(name) ? 'approved' : 'missing'});
    }
    assert.equal(op,'gateway-approval');
    assert.deepEqual(body,pins[name]);
    assert.ok(!approved.has(name));
    approved.add(name);
    return {ok:true, restartRequired:true};
  };
  for (let i=0; i<2; i++) await setupConnectors(api,async () => { restarts++; });
  assert.equal(restarts,2);
  assert.deepEqual([...approved], [eu,rep]);
});

test('a failed second scan stops both writes', async () => {
  const api = async (path, body) => {
    if (body) throw new Error('unexpected write');
    if (path === '/connectors') return {connectors:[{name:rep, enabled:true, chatTools:true}]};
    return path.includes(rep) ? state(rep,{gatewayAction:'denied'}) : state(eu);
  };
  await assert.rejects(setupConnectors(api,assert.fail), /refused/);
});
