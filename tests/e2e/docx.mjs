import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { accounts, loopback } from '../../runtime/accounts.mjs';
import { chatTurn } from './chat.mjs';

const original = '4287', revised = '5319';
const sentence = 'Miesięczny czynsz wynosi ' + original + ' zł.';
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;

// Probe executed inside the backend container (stdin JSON, base64 buffers).
// Output contains ONLY booleans and numbers - no raw document bytes, keys or content.
const PROBE_SCRIPT = String.raw`
const { XMLParser, XMLValidator } = require('fast-xml-parser');
const JSZip = require('jszip');

const REQ_PARTS = ['[Content_Types].xml', '_rels/.rels', 'word/document.xml', 'word/_rels/document.xml.rels'];
const PARSER_OPTS = { ignoreAttributes: false, attributeNamePrefix: '@_', preserveOrder: true,
  trimValues: false, processEntities: true, parseTagValue: false };

function elName(n) {
  if (!n || typeof n !== 'object') return null;
  for (const k of Object.keys(n)) {
    if (k === ':@' || k === '#text') continue;
    return k;
  }
  return null;
}

function elChildren(n) {
  const name = elName(n);
  if (!name) return [];
  const v = n[name];
  return Array.isArray(v) ? v : [];
}

function textOf(n) {
  let out = '';
  for (const c of elChildren(n)) {
    if (c && typeof c === 'object' && '#text' in c) out += String(c['#text'] ?? '');
  }
  return out;
}

async function analyze(bytes) {
  const zip = await JSZip.loadAsync(bytes, {checkCRC32: true});
  for (const part of REQ_PARTS) {
    if (!zip.file(part)) throw new Error('Part missing');
  }
  const docXml = await zip.file('word/document.xml').async('string');
  if (XMLValidator.validate(docXml) !== true) throw new Error('Invalid XML');
  const tree = new XMLParser(PARSER_OPTS).parse(docXml);
  if (!tree.some(node => node['w:document'])) throw new Error('Missing document element');
  const state = { paraCount: 0, delCount: 0, insCount: 0, buckets: [], paraIdx: -1, mode: 'acc' };
  const visit = (node) => {
    if (!node || typeof node !== 'object') return;
    const name = elName(node);
    if (!name) return;
    const children = elChildren(node);
    const prev = state.mode;
    if (name === 'w:p') {
      state.mode = 'acc';
      state.paraIdx++;
      state.paraCount++;
      state.buckets.push({ del: '', ins: '', acc: '' });
    } else if (name === 'w:del') {
      state.mode = 'del';
    } else if (name === 'w:ins') {
      state.mode = 'ins';
    } else if (name === 'w:t' || name === 'w:delText') {
      const text = textOf(node);
      if (text.length > 0 && state.paraIdx >= 0) {
        if (state.mode === 'del') { state.delCount++; state.buckets[state.paraIdx].del += text; }
        else if (state.mode === 'ins') { state.insCount++; state.buckets[state.paraIdx].ins += text; }
        else { state.buckets[state.paraIdx].acc += text; }
      }
    }
    for (const c of children) visit(c);
    state.mode = prev;
  };
  for (const top of tree) visit(top);

  return state.buckets;
}
(async () => {
  const { files, original, revised, sentence } = JSON.parse(require('node:fs').readFileSync(0,'utf8'));
  const [first, tracked, final] = await Promise.all(files.map(s => analyze(Buffer.from(s,'base64'))));
  const unchanged = p => !p.ins && !p.del;
  const same = first.length === tracked.length && first.length === final.length;
  const i = first.findIndex(p => p.acc === sentence);
  const check = same && i >= 0 && first.every(unchanged) && final.every(unchanged)
    && tracked[i].del === original && tracked[i].ins === revised
    && tracked[i].acc === sentence.replace(original,'')
    && final[i].acc === sentence.replace(original,revised)
    && first.every((p,j) => i === j || (unchanged(tracked[j])
      && p.acc === tracked[j].acc && p.acc === final[j].acc));
  console.log(JSON.stringify({ok:check, paragraphs:first.length}));
})().catch(() => console.log(JSON.stringify({ok:false})));
`;

export function verifyDocxBytes(instance,first,tracked,final) {
  const files = [first,tracked,final].map(buffer => buffer.toString('base64'));
  assert.equal(new Set(files).size,3,'Expected three distinct byte streams');
  const input = JSON.stringify({files, original, revised, sentence});
  const result = JSON.parse(instance.pipe(input,'exec','-T','backend','node','-e',PROBE_SCRIPT));
  assert.ok(result.ok && result.paragraphs > 0,'DOCX integrity, paragraph or tracked change mismatch');
}

function sql(instance,statement) {
  return instance.compose('exec','-T','db','psql','-XAt','--set','ON_ERROR_STOP=1',
    '-U','postgres','-c',statement).trim();
}

// Only approve the exact synthetic mutation in the current turn. Never take
// the first item from a shared approval inbox or replay the tool on failure.
async function approve(instance,user,request,turn,tool,validate) {
  const id = turn.events.find(e => e.type === 'mutation_staged')?.approval_id;
  assert.ok(uuid.test(id) && uuid.test(user.id) && uuid.test(turn.chatId));
  assert.ok(turn.tools[tool] === 1 && turn.saved.some(e => e.type === 'mutation_staged'
    && e.approval_id === id && e.tool === tool));
  const path = '/mutation-approvals/' + id;
  const {status,data} = await request(path);
  const card = data?.approval;
  assert.ok(status === 200 && card?.id === id && card.user_id === user.id && card.status === 'pending'
    && card.chat_id === turn.chatId && card.tool_name === tool && !card.executed_at);
  validate(card,card.tool_payload);
  const response = await request(path + '/approve','POST',{});
  assert.equal(response.status,200,'Approval status');
  const {approval,executed,partial,execution_error,result} = response.data;
  assert.ok(approval?.id === id && approval.status === 'approved' && approval.approved_by === user.id
    && approval.executed_at && executed === true && partial === false && execution_error === null,
  'Tool execution failed or incomplete');
  assert.ok(uuid.test(result?.document_id) && uuid.test(result.version_id));
  assert.equal((await request(path + '/approve','POST',{})).status,409,'Duplicate approval');
  const verdict = sql(instance,`select count(*), count(*) filter (where payload->>'decision'='approved'
    and payload->>'executed'='true' and payload->>'partial'='false'
    and payload->>'execution_error_present'='false')
    from audit_log where event_type='mutation.approval.decision' and actor_user_id='${user.id}'
    and chat_id='${turn.chatId}' and payload->>'approval_id'='${id}' and payload->>'tool_name'='${tool}'`);
  assert.equal(verdict,'2|1','Expected staging and one completed approval');
  return result;
}

export async function verifyDocx(instance,item) {
  assert.ok(instance.e2e && uuid.test(item.id));
  const {config} = instance;
  const {session,api} = accounts(config);
  const user = await session();
  const request = api(user.token);
  const title = 'Protokol najmu ' + randomBytes(3).toString('hex');
  const filename = title + '.docx';
  const create = await chatTurn(instance,{item,mutation:'generate_docx',
    prompt:`Użyj dokładnie raz narzędzia generate_docx. Utwórz nowy dokument w tej sprawie. Ustaw title na "${title}" i sections na [{"content":"${sentence}"}]. Bez nagłówków, dodatkowych danych i innych narzędzi. Po przekazaniu do zatwierdzenia odpowiedz tylko „Przekazano”, bez cytatów.`,
  });
  const first = await approve(instance,user,request,create,'generate_docx',(card,p) => {
    assert.ok(card.document_id === null && p.projectId === item.id && p.title === title && p.filename === filename
      && !p.landscape && !p.kancelaria && p.sections?.length === 1 && p.sections[0].content === sentence
      && !p.sections[0].heading && !p.sections[0].table && !p.sections[0].pageBreak,'Unexpected generation request');
  });
  assert.ok(first.filename === filename && first.version_number === 1);
  const doc = first.document_id;
  const base = '/single-documents/' + doc;
  const download = async version => {
    const response = await fetch(loopback(config.SUPABASE_PORT || '8800') + '/backend' + base + '/docx'
      + (version ? '?version_id=' + version : ''),{
      headers:{authorization:'Bearer ' + user.token},redirect:'error',signal:AbortSignal.timeout(60000),
    });
    assert.equal(response.status,200,'Download DOCX');
    const buffer = Buffer.from(await response.arrayBuffer());
    assert.ok(buffer.length > 100 && buffer.length < 1024 * 1024 && buffer.readUInt32LE() === 0x04034b50);
    return buffer;
  };
  const trackedCount = async () => {
    const result = await request(base + '/tracked-change-ids');
    assert.equal(result.status,200);
    return result.data.ids.length;
  };
  const before = await download(first.version_id);
  assert.equal(await trackedCount(),0);
  console.log('Verified generate_docx, scoped approval and initial Word file');
  const edit = await chatTurn(instance,{
    item,mutation:'edit_document',attachments:[{filename,document_id:doc}],
    prompt:`Odczytaj przez read_document załączony plik ${filename}, a potem wywołaj dokładnie raz edit_document dla tego samego doc_id. Edycja ma zastąpić wyłącznie liczbę ${original} liczbą ${revised}. W tablicy edits ma być tylko jedna pozycja z find="${original}" i replace="${revised}". Zachowaj resztę treści. Po przekazaniu do zatwierdzenia odpowiedz tylko „Przekazano”, bez cytatów.`,
  });
  assert.ok(edit.saved.some(e => e.type === 'doc_read' && e.document_id === doc));
  const second = await approve(instance,user,request,edit,'edit_document',(card,p) => {
    assert.ok(card.document_id === doc && p.document_id === doc && p.filename === filename
      && p.edits?.length === 1 && p.edits[0].find === original && p.edits[0].replace === revised,
    'Unexpected edit payload');
  });
  assert.ok(second.document_id === doc && second.version_number === 2 && second.version_id !== first.version_id
    && second.requested === 1 && second.applied === 1 && second.failed === 0 && !second.partial);
  assert.equal(await trackedCount(),2);
  const tracked = await download(second.version_id);
  const editId = sql(instance,`select id from document_edits where document_id='${doc}'
    and version_id='${second.version_id}' and status='pending'
    and deleted_text='${original}' and inserted_text='${revised}'`);
  assert.ok(uuid.test(editId),'Missing single tracked replacement');
  const {status,data} = await request(base + '/edits/' + editId + '/accept','POST',{});
  assert.ok(status === 200 && data.ok && data.version_id === second.version_id && data.remaining_pending === 0);
  assert.equal(await trackedCount(),0);
  const final = await download(second.version_id);
  verifyDocxBytes(instance,before,tracked,final);
  assert.ok(before.equals(await download(first.version_id)) && final.equals(await download()),
    'Original version changed or wrong active version');
  const counts = sql(instance,`select
    (select count(*) from document_versions where document_id='${doc}'),
    (select count(*) from document_versions where document_id='${doc}' and
      ((id='${first.version_id}' and version_number=1 and source='generated')
        or (id='${second.version_id}' and version_number=2 and source='assistant_edit'))),
    (select count(*) from documents where id='${doc}' and current_version_id='${second.version_id}'
       and project_id='${item.id}' and user_id='${user.id}'),
    (select count(*) from document_edits where id='${editId}' and status='accepted' and resolved_at is not null),
    (select count(*) from audit_log where event_type='document.edit_resolved'
      and document_id='${doc}' and actor_user_id='${user.id}'
      and payload->>'mode'='accept' and payload->>'edit_id'='${editId}'
      and payload->>'version_id'='${second.version_id}')`);
  assert.equal(counts,'2|2|1|1|1','Version or resolution audit mismatch');
  console.log('Verified edited DOCX, tracked replacement, acceptance, V1 and V2 XML and three decisions');
  return {id:doc,filename,version:second.version_id};
}
