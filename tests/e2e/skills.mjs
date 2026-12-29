import assert from 'node:assert/strict';
import { accounts, loopback } from '../../runtime/accounts.mjs';
import { model as MODEL } from './chat.mjs';

const STAGES = ['recenzent', 'adwokat', 'pisz-po-ludzku'];
const UUID_RE = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;

// Only the stack handles the external connection to OpenRouter.
function backendRequest(config, token) {
  const base = loopback(config.SUPABASE_PORT || '8800') + '/backend';
  return async (path, method = 'GET', body) => {
    if (!path.startsWith('/') || path.startsWith('//')) throw new Error('Invalid API path');
    const response = await fetch(base + path, {
      method,
      redirect: 'error',
      signal: AbortSignal.timeout(585000),
      headers: {
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        authorization: 'Bearer ' + token,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await response.json().catch(() => null);
    const retry = response.headers.get('retry-after');
    const retryAfter = /^\d{1,8}$/.test(retry ?? '') ? Number(retry) : undefined;
    return { status: response.status, data, retryAfter };
  };
}

function withoutSpaces(text) {
  return String(text ?? '').replace(/\s/g, '');
}

/** Kwota zachowana: cyfry bez zmian, spacje tysięcy i grosze dozwolone. */
function preservesRent(text) {
  return /(?<!\d)4287(?:[,.]00)?(?:zł|PLN)/i.test(withoutSpaces(text));
}

export async function verifySkills(instance, item, inventory) {
  const { config, compose } = instance;
  assert.ok(instance.e2e, 'Expected E2E stack');
  if (!UUID_RE.test(item.id ?? '')) throw new Error('Invalid project id');
  const expected = inventory.skills;
  assert.deepEqual(expected, STAGES);

  const { session, api } = accounts(config);
  const { token, id: actorId } = await session();
  if (!UUID_RE.test(actorId ?? '')) throw new Error('Invalid operator id');

  // 1. Prawdziwy katalog umiejętności z inwentarzem.
  const request = api(token);
  const skills = await request('/skills');
  assert.equal(skills.status, 200, 'GET /skills status');
  assert.ok(skills.data.installed?.length === 0, 'Unexpected additional skills');
  const builtin = Array.isArray(skills.data?.builtin) ? skills.data.builtin : [];
  assert.deepEqual(builtin.map(entry => entry.id), expected, 'Skills catalog matches inventory');

  // 2. Trzy etapy doskonalenia draftu przez prawdziwego Patrona.
  const draft = 'Czynsz najmu za czerwiec 2026 wynosi 4287 zł. Wzywam do uiszczenia tej kwoty do dnia 7 lipca 2026 roku. Proszę o zapłatę czynszu.';
  const query = sql => compose('exec','-T','db','psql','-XAt','--set','ON_ERROR_STOP=1','-U','postgres','-c',sql).trim();
  const baseline = query('select coalesce(max(id),0) from public.audit_log');
  assert.match(baseline, /^\d+$/);
  const refine = await backendRequest(config, token)('/draft/refine', 'POST', {
    text: draft,
    context: 'Krótki akapit wezwania do zapłaty. Zachowaj kwotę w złotych, zapisaną cyframi. Zwróć sam akapit po redakcji, najwyżej trzy zdania.',
    model: MODEL,
    stages: STAGES,
    project_id: item.id,
  });
  if (refine.status === 429) {
    const after = refine.retryAfter === undefined ? '' : ' Retry after ' + refine.retryAfter + 's.';
    throw new Error('Refine rate limited.' + after);
  }
  assert.equal(refine.status, 200, 'POST /draft/refine status');
  const result = refine.data;
  assert.ok(Array.isArray(result.stages) && result.stages.length === STAGES.length, 'Stage count');
  assert.deepEqual(result.stages.map(stage => stage.stage), STAGES, 'Stage order');
  for (const stage of result.stages) {
    assert.ok(typeof stage.output === 'string' && stage.output.length > 0, 'Empty stage result ' + stage.stage);
    assert.ok(preservesRent(stage.output), 'Rent amount not preserved at stage ' + stage.stage);
  }
  assert.ok(typeof result.final === 'string' && result.final.length > 0, 'Missing final result');
  assert.ok(result.final !== draft, 'Overall result unchanged');
  assert.ok(preservesRent(result.final), 'Rent amount not preserved in final result');

  assert.ok(result.stages.at(-1).output === result.final, 'Final result is not the last stage');

  // 3. Nowy wpis audytu defense.pipeline.run po przejściu przez pipeline.
  const sql = `select count(*) from public.audit_log
    where event_type='defense.pipeline.run'
      and actor_user_id='${actorId}'
      and payload->>'model'='${MODEL}'
      and id > ${baseline}
      and payload->'stages'='["recenzent","adwokat","pisz-po-ludzku"]'::jsonb
      and payload->'skipped_skills'='[]'::jsonb
      and (payload->>'text_len')::int=${draft.length}
      and (payload->>'final_len')::int=${result.final.length}`;
  assert.equal(query(sql), '1', 'Missing unique defense.pipeline.run audit row');
  console.log('Verified recenzent, adwokat, pisz-po-ludzku, preserved rent and new pipeline audit');
}
