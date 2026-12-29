import assert from 'node:assert/strict';
import { accounts } from '../../runtime/accounts.mjs';
import { checkInventory } from '../../runtime/inventory.mjs';
import { chatTurn } from './chat.mjs';

// Compare every tool result with the exact prompt in the running image.
// Only the public IDs and titles cross back from this probe.
const probe = String.raw`
const assert = require('node:assert/strict');
const { BUILTIN_WORKFLOWS } = require('./dist/lib/builtinWorkflows');
const { buildWorkflowStore } = require('./dist/lib/chat/persistence');
const { runToolCalls } = require('./dist/lib/chat/tool-dispatch');
const { createServerSupabase } = require('./dist/lib/supabase');

(async () => {
  const user = process.argv[2];
  const db = createServerSupabase();
  const store = await buildWorkflowStore(user,null,db);
  const call = async (name,id) => {
    const chunks = [];
    const payload = {id:'check',function:{name,arguments:JSON.stringify({workflow_id:id})}};
    const result = await runToolCalls([payload],new Map(),user,db,line => chunks.push(line),store);
    assert.equal(result.toolResults.length,1);
    const [tool] = result.toolResults;
    assert.ok(tool.role === 'tool' && tool.tool_call_id === payload.id);
    return {text:tool.content,applied:result.workflowsApplied,chunks};
  };
  const list = await call('list_workflows');
  assert.ok(!list.applied.length && !list.chunks.length);
  const available = JSON.parse(list.text);
  const titles = {};
  for (const {id,title,prompt_md} of BUILTIN_WORKFLOWS) {
    assert.ok(title && prompt_md.trim() && !Object.hasOwn(titles,id));
    assert.ok(available.some(w => w.id === id && w.title === title));
    const read = await call('read_workflow',id);
    assert.ok(read.text === prompt_md);
    assert.deepEqual(read.applied,[{workflow_id:id,title}]);
    const event = {type:'workflow_applied',workflow_id:id,title};
    assert.deepEqual(read.chunks,['data: ' + JSON.stringify(event) + '\n\n']);
    titles[id] = title;
  }
  const miss = await call('read_workflow','no-such-workflow');
  assert.ok(/not found/.test(miss.text) && !miss.applied.length && !miss.chunks.length);
  console.log(JSON.stringify({ok:true,titles}));
})().catch(() => console.log(JSON.stringify({ok:false})));
`;

export async function verifyWorkflows(instance,inventory) {
  assert.ok(instance.e2e, 'Expected isolated E2E stack');
  const ids = checkInventory(inventory).workflows;
  const {id} = await accounts(instance.config).session();
  assert.ok(/^[a-f0-9-]{36}$/.test(id));
  const result = JSON.parse(instance.pipe(probe,'exec','-T','backend','node','-',id));
  assert.ok(result.ok,'Native workflow probe failed');
  assert.deepEqual(Object.keys(result.titles),ids);
  console.log('Verified all native workflow prompts and negative controls');
  const turn = await chatTurn(instance,{
    prompt:'Porównuję instrukcje przepływów w bibliotece. Użyj dokładnie czterech wywołań read_workflow, po jednym dla każdego workflow_id: '
      + ids.join(', ') + '. Na podstawie treści instrukcji porównaj w czterech zdaniach ich zakres i wymagany format wyniku. Nie wykonuj opisanych w nich operacji na dokumentach, nie twórz plików. Odpowiedz zwykłym tekstem, po polsku, bez cytowań. To opis biblioteki, bez dokumentów źródłowych.',
  });
  assert.equal(turn.tools.read_workflow,ids.length);
  for (const list of [turn.events,turn.saved]) {
    const applied = list.filter(e => e.type === 'workflow_applied');
    assert.equal(applied.length,ids.length);
    assert.ok(ids.every(id => applied.some(e => e.workflow_id === id && e.title === result.titles[id])));
    assert.ok(!list.some(e => ['doc_created','doc_edited','doc_replicated','doc_commented'].includes(e.type)));
  }
  assert.ok(/kredyt|finansowa|credit/iu.test(turn.text) && /karn|criminal/iu.test(turn.text)
    && /wspólnik|udziałow|akcjonari|akcjonar|shareholder/iu.test(turn.text)
    && /warunk|checklist|precedent/iu.test(turn.text),'Missing workflow comparison');
  console.log('Verified four read_workflow calls in live chat, saved history and audit');
}
