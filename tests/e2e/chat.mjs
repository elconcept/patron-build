import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { accounts, loopback } from '../../runtime/accounts.mjs';

export const model = process.env.E2E_LLM_MODEL || 'gemini-3.1-flash-lite-preview';
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const failed = new Set(['error','mcp_error','citations_parse_failed','incomplete']);

function providerLabel(id) {
  if (id.startsWith('openrouter/')) return 'openrouter';
  if (id.startsWith('claude')) return 'anthropic';
  if (id.startsWith('gpt-')) return 'openai';
  if (id.startsWith('gemini')) return 'google';
  if (id.startsWith('ollama/')) return 'ollama';
  return 'unknown';
}

// Patron emits one data line per event. Consume EOF, since it persists the
// assistant message after [DONE]. Never put raw model or provider text in CI logs.
export async function readStream(response) {
  assert.equal(response.status,200,'Chat request');
  assert.ok(/^text\/event-stream\b/i.test(response.headers.get('content-type')));
  const events = [];
  let done = false, buffer = '', size = 0;
  for await (const chunk of response.body.pipeThrough(new TextDecoderStream())) {
    size += chunk.length;
    assert.ok(size <= 8 * 1024 * 1024, 'Oversized event stream');
    buffer = (buffer + chunk).replaceAll('\r\n','\n');
    let index;
    while ((index = buffer.indexOf('\n\n')) >= 0) {
      const record = buffer.slice(0,index);
      buffer = buffer.slice(index+2);
      if (!record || record.startsWith(':')) continue;
      assert.ok(!done && record.startsWith('data: '),'Invalid SSE framing');
      const value = record.slice(6);
      if (value === '[DONE]') { done = true; continue; }
      let event;
      try { event = JSON.parse(value); } catch { throw new Error('Malformed Patron event'); }
      assert.ok(typeof event?.type === 'string' && !failed.has(event.type) && !event.parse_error,
        `Patron reported a failed or incomplete stream (type=${event?.type}, code=${event?.code || event?.error || 'none'})`);
      // These may contain reasoning traces, which are not evidence of tool execution.
      if (event.type !== 'reasoning_delta') events.push(event);
    }
  }
  assert.ok(done && !buffer.trim() && events.length, 'Truncated or empty stream');
  return events;
}

function checkAudit(compose,chatId,projectId) {
  assert.ok(uuid.test(chatId) && (!projectId || uuid.test(projectId)));
  assert.match(model, /^[A-Za-z0-9._:/-]+$/, 'Unsafe model id');
  const provider = providerLabel(model);
  const scope = projectId ? "payload->>'case_id'='" + projectId + "'" : "payload->>'case_id' is null";
  const sql = `select
    count(*) filter (where event_type='chat.message.user'),
    count(*) filter (where event_type='chat.message.assistant' and payload->>'model'='${model}'),
    count(*) filter (where event_type='llm_route' and payload->>'model'='${model}'
      and payload->>'provider'='${provider}' and payload->>'decision'='allow'
      and payload->>'outcome'='ok' and payload->>'stop_reason'='complete' and ${scope}),
    coalesce(max(payload->>'tool_calls') filter (where event_type='llm_route'), '{}')
    from audit_log where chat_id='${chatId}'`;
  return compose('exec','-T','db','psql','-XAt','--set','ON_ERROR_STOP=1','-U','postgres','-c',sql).trim();
}

export async function chatTurn({config,compose,e2e},{prompt,item,attachments,workflow,mutation}) {
  assert.ok(e2e && (!item || uuid.test(item.id)), 'Expected isolated E2E stack');
  const {session,api} = accounts(config);
  const {token} = await session();
  const path = item ? '/projects/' + item.id + '/chat' : '/chat';
  const response = await fetch(loopback(config.SUPABASE_PORT || '8800') + '/backend' + path,{
    method:'POST',redirect:'error',headers:{authorization:'Bearer ' + token,'content-type':'application/json'},
    body:JSON.stringify({model,messages:[{role:'user',content:prompt,workflow}],attached_documents:attachments}),
    signal:AbortSignal.timeout(360000),
  });
  const events = await readStream(response);
  const ids = events.filter(e => e.type === 'chat_id');
  const chatId = ids[0]?.chatId;
  assert.ok(ids.length === 1 && uuid.test(chatId), 'Missing unique chat ID');
  const history = await api(token)('/chat/' + chatId);
  assert.equal(history.status,200,'Read chat');
  const {chat,messages} = history.data;
  assert.ok(chat.id === chatId && chat.project_id === (item?.id ?? null));
  assert.ok(messages.length === 2 && messages[0].role === 'user' && messages[0].content === prompt
    && messages[1].role === 'assistant' && messages.every(m => m.chat_id === chatId),'Chat history mismatch');
  const saved = messages[1].content;
  const annotations = messages[1].annotations || [];
  assert.ok(Array.isArray(saved) && [...saved,...annotations].every(e => !failed.has(e.type)));
  const text = events.filter(e => e.type === 'content_delta').map(e => e.text).join('');
  assert.ok(text === saved.filter(e => e.type === 'content').map(e => e.text).join(''),
    'Stream and saved response differ');
  assert.ok(text.trim().length > 0 || mutation, 'Empty answer');
  const staged = e => e.type === 'mutation_staged';
  for (const list of [events,saved]) {
    const cards = list.filter(staged);
    assert.ok(mutation ? cards.length === 1 && cards[0].tool === mutation : !cards.length,
      'Unexpected or missing approval');
  }
  // The audit append is asynchronous. All three messages must be from this fresh chat.
  for (let i=0;i<20;i++) {
    const row = checkAudit(compose,chatId,item?.id);
    if (row.startsWith('1|1|1|')) return {chatId,text,events,saved,annotations,tools:JSON.parse(row.slice(6)),messages};
    await delay(250);
  }
  throw new Error(`Missing completed ${providerLabel(model)} call or chat audit`);
}

export async function verifyChats(instance,item,doc) {
  const ordinary = await chatTurn(instance,{
    prompt:'Ile wynosi suma 283 i 142? Podaj wynik cyframi, bez narzędzi i bez dodatkowych słów.',
  });
  assert.ok(/\b425\b/.test(ordinary.text) && !Object.keys(ordinary.tools).length,'Plain chat arithmetic');
  console.log('Verified ordinary chat, streamed answer, history and route audit');
  const filename = 'zalacznik.pdf';
  const project = await chatTurn(instance,{
    item,attachments:[{filename,document_id:doc.id}],
    prompt:'Wywołaj read_document dla załącznika zalacznik.pdf używając jego doc_id z listy załączników. Odczytaj z pierwszej strony liczbę po słowie PATRON oraz kwotę miesięcznej wpłaty w złotych. Podaj obie liczby cyframi i numer strony. Dodaj cytat dosłowny zdania o kwocie z tej strony w standardowym bloku CITATIONS Patrona. Nie korzystaj z innych narzędzi.',
  });
  const {events,saved,text,annotations,tools} = project;
  assert.ok(ordinary.chatId !== project.chatId && /\b76\s?983\b/.test(text) && /\b4\s?287\b/.test(text),
    'Missing scan markers in project answer');
  const same = e => e.document_id === doc.id && e.filename === filename;
  const start = events.findIndex(e => e.type === 'tool_call_start' && e.name === 'read_document');
  const loading = events.findIndex(e => e.type === 'doc_read_start' && same(e));
  const read = events.findIndex(e => e.type === 'doc_read' && same(e));
  assert.ok(start >= 0 && start < loading && loading < read && tools.read_document >= 1);
  assert.ok(saved.some(e => e.type === 'doc_read' && same(e)), 'Missing saved read');
  const source = e => same(e) && e.version_id === doc.version && e.version_number === 1
    && Number(e.page) === 1 && /\b4\s?287\b/.test(e.quote);
  const live = events.find(e => e.type === 'citations');
  const citation = annotations.find(e => e.type === 'citation_data' && source(e) && e.grounding === 'verified');
  assert.ok(citation && live?.citations.some(c => c.ref === citation.ref && source(c) && c.quote === citation.quote)
    && live.grounding[citation.ref]?.decision === 'verified','No verified scan citation in SSE and history');
  console.log('Verified case chat, read_document, both scan markers and grounded page 1 citation in V1');
}
