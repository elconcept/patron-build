#!/usr/bin/env node
/* Refresh an explicitly enumerated, strictly zero-price OmniRoute pool.
 * Runtime manifest and operator credentials stay on the gateway host.
 * This script never performs inference or prints credentials.
 */
const fs = require('node:fs');
const path = require('node:path');

const KNOWN_ORDER = [
  'nvidia/nemotron-3-ultra-550b-a55b:free',
  'baidu/ernie-5.5-flash-preview:free',
  'particle-ai/particle-1:free',
  'nvidia/nemotron-3.5-super-vl:free',
  'nvidia/nemotron-3.5-lightning:free',
  'recursive/flint-v1.0:free',
  'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free',
  'liquid/lfm-3-1.7b:free',
];

// Pinned steps (FREE_POOL_PINNED_STEPS, JSON array) lead the combo and survive every refresh:
// non-OpenRouter free/prepaid sources such as an OpenCode server or a prepaid Dahl balance.
function parsePinnedSteps(raw) {
  const steps = JSON.parse(raw || '[]');
  if (!Array.isArray(steps)) throw new Error('FREE_POOL_PINNED_STEPS must be a JSON array');
  const ids = new Set();
  return steps.map(step => {
    for (const field of ['id', 'providerId', 'model']) {
      if (typeof step?.[field] !== 'string' || !step[field]) throw new Error('Pinned step needs ' + field);
    }
    if (step.id.startsWith('patron-free-')) throw new Error('Pinned step id must not use the patron-free- prefix');
    if (ids.has(step.id)) throw new Error('Duplicate pinned step id ' + step.id);
    ids.add(step.id);
    if (!Array.isArray(step.allowedConnectionIds) || !step.allowedConnectionIds.length)
      throw new Error('Pinned step ' + step.id + ' needs allowedConnectionIds');
    return { id: step.id, kind: 'model', providerId: step.providerId, model: step.model,
      allowedConnectionIds: step.allowedConnectionIds, label: step.label || step.id, weight: 0 };
  });
}

function pinnedAccess(pinned) {
  return { models: [...new Set(pinned.map(step => step.model))],
    connections: [...new Set(pinned.flatMap(step => step.allowedConnectionIds))] };
}

function zeroPriceTextModel(model) {
  const zero = value => (typeof value === 'number' || typeof value === 'string')
    && value !== '' && String(value).trim() !== '' && Number.isFinite(Number(value)) && Number(value) === 0;
  return Boolean(typeof model?.id === 'string'
    && model.id.endsWith(':free')
    && model.architecture?.input_modalities?.includes('text')
    && model.architecture?.output_modalities?.includes('text')
    && model.pricing && typeof model.pricing === 'object'
    && ['prompt', 'completion'].every(key => Object.hasOwn(model.pricing, key)
      && zero(model.pricing[key]))
    && Object.values(model.pricing).every(zero));
}

function rankModels(models) {
  const rank = new Map(KNOWN_ORDER.map((id, index) => [id, index]));
  const parameters = model => model.supported_parameters || [];
  return [...models].sort((a, b) => {
    const known = (rank.get(a.id) ?? 1000) - (rank.get(b.id) ?? 1000);
    if (known) return known;
    // Newly discovered free models are included after the reviewed order.
    // This is a documented-capability heuristic, not a quality benchmark.
    for (const feature of ['tools', 'structured_outputs', 'response_format']) {
      const difference = Number(parameters(b).includes(feature)) - Number(parameters(a).includes(feature));
      if (difference) return difference;
    }
    return (Number(b.context_length) || 0) - (Number(a.context_length) || 0)
      || a.id.localeCompare(b.id);
  });
}

function initialPassword() {
  if (process.env.INITIAL_PASSWORD) return process.env.INITIAL_PASSWORD;
  const file = process.env.OMNIROUTE_OPERATOR_ENV || '/run/operator.env';
  const line = fs.readFileSync(file, 'utf8').split(/\r?\n/)
    .find(value => /^\s*(?:export\s+)?INITIAL_PASSWORD\s*=/.test(value));
  if (!line) throw new Error('Operator password is not configured');
  const raw = line.replace(/^\s*(?:export\s+)?INITIAL_PASSWORD\s*=\s*/, '').trim();
  if (raw.startsWith('"')) return JSON.parse(raw);
  if (raw.startsWith("'") && raw.endsWith("'")) return raw.slice(1, -1);
  return raw.replace(/\s+#.*$/, '');
}

async function refresh() {
  const directory = process.env.PATRON_ROUTING_DIR || '/maintenance';
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  const manifestPath = path.join(directory, 'manifest.json');
  const manifest = JSON.parse(fs.existsSync(manifestPath)
    ? fs.readFileSync(manifestPath, 'utf8')
    : process.env.PATRON_ROUTING_MANIFEST || '{}');
  const origin = process.env.OMNIROUTE_ORIGIN;
  if (!origin) throw new Error('OMNIROUTE_ORIGIN must be configured explicitly');
  let authentication;
  if (process.env.OMNIROUTE_MANAGEMENT_KEY) {
    authentication = { Authorization: 'Bearer ' + process.env.OMNIROUTE_MANAGEMENT_KEY };
  } else {
    const login = await fetch(origin + '/api/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin },
      body: JSON.stringify({ password: initialPassword() }), signal: AbortSignal.timeout(20000),
    });
    if (!login.ok) throw new Error('Management authentication failed: HTTP ' + login.status);
    authentication = { Cookie: login.headers.getSetCookie().map(value => value.split(';')[0]).join('; ') };
  }
  async function api(endpoint, method = 'GET', body) {
    const response = await fetch(origin + endpoint, {
      method, headers: { ...authentication, Origin: origin,
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(60000),
    });
    if (!response.ok) throw new Error(method + ' ' + endpoint + ': HTTP ' + response.status);
    return response.json();
  }
  const comboNames = ['patron-free-llm', 'patron-openrouter'];
  const connectionIds = [...new Set(manifest.openrouterConnectionIds
    || manifest.free.models.flatMap(step => step.allowedConnectionIds || []))];
  if (!connectionIds.length || !manifest.freeId || !manifest.openrouterKeyIds?.length)
    throw new Error('The scoped free-pool manifest is incomplete');
  const compat = manifest.freeCompatId;
  const pinned = parsePinnedSteps(process.env.FREE_POOL_PINNED_STEPS);
  const pinnedAllowed = pinnedAccess(pinned);
  try {
    const response = await fetch('https://openrouter.ai/api/v1/models', { signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw new Error('Public price catalog: HTTP ' + response.status);
    const publicModels = (await response.json()).data;
    if (!Array.isArray(publicModels)) throw new Error('Public price catalog has an invalid shape');
    const available = new Map();
    let liveAccounts = 0;
    for (const id of connectionIds) {
      try {
        const discovered = await api('/api/providers/' + id + '/models?refresh=true&chatOnly=true');
        if (discovered.source !== 'api' || !Array.isArray(discovered.models)) continue;
        await api('/api/providers/' + id + '/sync-models', 'POST', {});
        liveAccounts++;
        for (const model of discovered.models) {
          const modelId = typeof model === 'string' ? model : model.id ?? model.modelId;
          if (typeof modelId !== 'string') continue;
          const ids = available.get(modelId) || [];
          ids.push(id); available.set(modelId, ids);
        }
      } catch { /* An unavailable account cannot admit any new models. */ }
    }
    if (!liveAccounts) throw new Error('No existing OpenRouter account returned a live catalog');
    const eligible = rankModels(publicModels.filter(model => zeroPriceTextModel(model) && available.has(model.id)));
    if (!eligible.length) throw new Error('No live model passed the strict zero-price check');
    const ids = eligible.map(model => model.id);
    const allowedModels = [...pinnedAllowed.models, ...ids, ...ids.map(id => 'openrouter/' + id), ...comboNames];
    // Shrink permissions first: a removed or repriced model becomes forbidden
    // before the combo is changed. No wildcard or all-model permission is used.
    for (const keyId of manifest.openrouterKeyIds) await api('/api/keys/' + keyId, 'PATCH', {
      modelAccessMode: 'restricted', allowedModels, allowedCombos: comboNames,
      connectionAccessMode: 'restricted', allowedConnections: [...new Set([...connectionIds, ...pinnedAllowed.connections])],
      preferredConnections: [], forcedModel: null, allowAutoCombos: false, compressionEnabled: false,
    });
    const freeSteps = eligible.map((model, index) => ({
      id: 'patron-free-' + (index + 1), kind: 'model', model: 'openrouter/' + model.id,
      providerId: 'openrouter', allowedConnectionIds: available.get(model.id),
      label: 'Free ' + (index + 1) + ' — ' + model.id, weight: 0,
    }));
    const models = [...pinned, ...freeSteps];
    await api('/api/combos/' + manifest.freeId, 'PUT', {
      isActive: true, strategy: 'priority', models,
      config: { ...manifest.free.config, compressionMode: 'off', fallbackCompressionMode: 'off',
        maxRetries: 0, maxSetRetries: 0, maxGlobalAttempts: Math.min(200, Math.max(2, models.length * 2)) },
    });
    if (compat) await api('/api/combos/' + compat, 'PUT', { isActive: true });
    manifest.free.models = models;
    manifest.freeCatalogVerifiedAt = new Date().toISOString();
    manifest.freeCatalogEligibleCount = freeSteps.length;
    const temporary = manifestPath + '.next';
    fs.writeFileSync(temporary, JSON.stringify(manifest, null, 2), { mode: 0o600 });
    fs.renameSync(temporary, manifestPath);
    fs.writeFileSync(path.join(directory, 'free-pool-status.json'), JSON.stringify({
      verifiedAt: manifest.freeCatalogVerifiedAt, eligibleCount: freeSteps.length, pinnedSteps: pinned.map(step => step.id),
      liveAccounts, paidFallback: false, modelIds: ids,
      capabilities: eligible.map(model => ({ id: model.id, context: model.context_length,
        tools: model.supported_parameters?.includes('tools') === true,
        json: model.supported_parameters?.includes('response_format') === true,
        structuredOutputs: model.supported_parameters?.includes('structured_outputs') === true })),
    }, null, 2), { mode: 0o600 });
    console.log(JSON.stringify({ event: 'free_pool_refreshed', models: freeSteps.length, pinned: pinned.length, liveAccounts, paidFallback: false }));
  } catch (error) {
    // Fail closed if prices or account eligibility cannot be verified: OpenRouter steps are removed,
    // pinned steps (no OpenRouter price dependency) keep serving.
    for (const keyId of manifest.openrouterKeyIds) await api('/api/keys/' + keyId, 'PATCH', {
      modelAccessMode: 'restricted', allowedModels: [...pinnedAllowed.models, ...comboNames], allowedCombos: comboNames,
    }).catch(() => {});
    await api('/api/combos/' + manifest.freeId, 'PUT', pinned.length
      ? { isActive: true, strategy: 'priority', models: pinned }
      : { isActive: false }).catch(() => {});
    if (compat) await api('/api/combos/' + compat, 'PUT', { isActive: false }).catch(() => {});
    throw error;
  }
}

function selfTest() {
  const assert = require('node:assert/strict');
  const free = { id: 'vendor/model:free', architecture: { input_modalities: ['text'], output_modalities: ['text'] }, pricing: { prompt: '0', completion: '0' } };
  assert.equal(zeroPriceTextModel(free), true);
  for (const pricing of [{ prompt: '0', completion: '1' }, { prompt: '0' }, { prompt: '0', completion: null },
    { prompt: '0', completion: '' }, { prompt: '0', completion: '0', request: '0.01' },
    { prompt: '0', completion: false }, { prompt: '0', completion: 'unknown' }]) assert.equal(Boolean(zeroPriceTextModel({ ...free, pricing })), false);
  assert.equal(zeroPriceTextModel({ ...free, id: 'vendor/paid-model' }), false);
  assert.equal(zeroPriceTextModel({ ...free, architecture: { output_modalities: ['audio'] } }), false);
  assert.deepEqual(rankModels([{ ...free, id: KNOWN_ORDER[7] }, { ...free, id: KNOWN_ORDER[0] }]).map(model => model.id), [KNOWN_ORDER[0], KNOWN_ORDER[7]]);
  const pinned = parsePinnedSteps(JSON.stringify([{ id: 'oc-1', providerId: 'opencode-server', model: 'opencode-server/m', allowedConnectionIds: ['c1'] },
    { id: 'dahl-1', providerId: 'dahl', model: 'zai-org/GLM-5.3-Flash', allowedConnectionIds: ['c2', 'c1'] }]));
  assert.deepEqual(pinned.map(step => step.kind), ['model', 'model']);
  assert.deepEqual(pinnedAccess(pinned), { models: ['opencode-server/m', 'zai-org/GLM-5.3-Flash'], connections: ['c1', 'c2'] });
  assert.deepEqual(parsePinnedSteps(''), []);
  for (const bad of ['{}', '[{"id":"x"}]', '[{"id":"patron-free-1","providerId":"p","model":"m","allowedConnectionIds":["c"]}]',
    '[{"id":"x","providerId":"p","model":"m","allowedConnectionIds":[]}]']) assert.throws(() => parsePinnedSteps(bad));
  console.log('Strict free-price, modality, ranking and pinned-step checks passed.');
}

if (require.main === module) {
  if (process.argv.includes('--self-test')) selfTest();
  else if (process.argv.includes('--watch')) {
    let running = false;
    const tick = async () => {
      if (running) return;
      running = true;
      try { await refresh(); } catch (error) { console.error(JSON.stringify({ event: 'free_pool_refresh_failed', message: error.message })); }
      finally { running = false; }
    };
    const hours = Number(process.env.FREE_POOL_REFRESH_HOURS || 6);
    if (!Number.isFinite(hours) || hours < 1) throw new Error('FREE_POOL_REFRESH_HOURS must be at least one hour');
    void tick(); setInterval(tick, hours * 3600000);
  } else refresh().catch(error => { console.error(JSON.stringify({ event: 'free_pool_refresh_failed', message: error.message })); process.exitCode = 1; });
}

module.exports = { zeroPriceTextModel, rankModels, parsePinnedSteps, pinnedAccess };
