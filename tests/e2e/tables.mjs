import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { accounts, loopback } from '../../runtime/accounts.mjs';
import { model, readStream } from './chat.mjs';

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const columns = [
  {index:0, name:'Najemca', prompt:'Podaj dokładny identyfikator najemcy. Nazwy spółek zapisano w postaci [ORG_n]. Przepisz dosłownie wraz z nawiasami token przy roli (Najemca), zachowując jego numer. Cytuj tę część komparycji.'},
  {index:1, name:'Powierzchnia (m2)', prompt:'Podaj powierzchnię przedmiotu najmu w m2 cyframi.'},
  {index:2, name:'Czynsz', prompt:'Podaj stawkę czynszu za m2 z walutą.'},
  {index:3, name:'Zabezpieczenie', prompt:'Wymień zabezpieczenia najmu, ich rodzaj i kwotę lub krotność.'},
];
const scanColumns = [{index:0,name:'Wpłata',prompt:'Podaj miesięczną wpłatę cyframi w zł. Przytocz dosłowne zdanie o wpłacie w cytacie [[page:1||quote:...]].'}];

// Reuse the two synthetic contracts from the upstream smoke test as plain
// JSON strings. The upstream runner itself starts a separate desktop database.
function leaseFiles(instance) {
  const script = readFileSync('patron/backend/scripts/smoke-surfaces.ts','utf8');
  const paragraphs = ['A','B'].map(letter => {
    const source = script.split('const LEASE_' + letter + ' = [')[1]?.split('\n];')[0];
    assert.ok(source,'Missing synthetic lease from upstream');
    const lines = JSON.parse('[' + source.trim().replace(/,$/,'') + ']');
    assert.ok(lines.length > 4 && lines.every(s => typeof s === 'string'));
    return lines;
  });
  const encoder = `
    const {Document,Packer,Paragraph} = require('docx');
    const body = JSON.parse(require('node:fs').readFileSync(0,'utf8'));
    Promise.all(body.map(lines => Packer.toBase64String(new Document({
      sections:[{children:lines.map(t => new Paragraph(t))}],
    })))).then(files => console.log(JSON.stringify(files)));
  `;
  return JSON.parse(instance.pipe(JSON.stringify(paragraphs),'exec','-T','backend','node','-e',encoder))
    .map(data => Buffer.from(data,'base64'));
}

function sql(instance,statement) {
  return instance.compose('exec','-T','db','psql','-XAt','--set','ON_ERROR_STOP=1',
    '-U','postgres','-c',statement).trim();
}

async function uploadLeases(instance,base,token,project) {
  const ids = [];
  for (const [i,bytes] of leaseFiles(instance).entries()) {
    const data = new FormData();
    data.set('file',new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'}),
      'umowa-' + (i ? 'B' : 'A') + '.docx');
    const r = await fetch(base + '/projects/' + project + '/documents',{method:'POST',
      headers:{authorization:'Bearer ' + token},redirect:'error',body:data,signal:AbortSignal.timeout(90000)});
    assert.equal(r.status,201,'Lease upload');
    const doc = await r.json();
    assert.ok(uuid.test(doc.id) && doc.status === 'ready' && doc.project_id === project
      && doc.file_type === 'docx' && doc.security?.action === 'allowed');
    ids.push(doc.id);
  }
  assert.equal(new Set(ids).size,2);
  const statement = `select count(distinct document_id),count(*) filter (where embedding is null)
    from doc_chunks where document_id in ('${ids[0]}','${ids[1]}')`;
  for (let i=0;i<90;i++) {
    if (sql(instance,statement) === '2|0') return ids;
    await delay(1000);
  }
  throw new Error('Two indexed leases required');
}

async function generate(instance,ctx,docs,fields,workflow) {
  const {request,base,token,project,userId} = ctx;
  const created = await request('/tabular-review','POST',{
    title:'Próba tabel',project_id:project,document_ids:docs,columns_config:fields,workflow_id:workflow,
  });
  assert.equal(created.status,201,'Create review');
  const id = created.data.id;
  assert.ok(uuid.test(id) && created.data.project_id === project && created.data.workflow_id === (workflow || null));
  const path = '/tabular-review/' + id;
  const total = docs.length * fields.length;
  const pending = await request(path);
  assert.ok(pending.status === 200 && pending.data.cells.length === total
    && pending.data.cells.every(c => c.status === 'pending'));
  const current = sql(instance,'select max(id) from audit_log');
  assert.match(current,/^\d+$/);
  const response = await fetch(base + path + '/generate',{method:'POST',redirect:'error',
    headers:{authorization:'Bearer ' + token,'content-type':'application/json'},
    body:'{}',signal:AbortSignal.timeout(360000)});
  const events = await readStream(response);
  const stored = await request(path);
  assert.equal(stored.status,200);
  const {cells,documents,review} = stored.data;
  assert.ok(review.id === id && review.is_owner && documents.length === docs.length
    && docs.every(doc => documents.some(d => d.id === doc)));
  assert.equal(cells.length,total);
  assert.ok(events.every(e => e.type === 'cell_update' && ['generating','done'].includes(e.status)));
  assert.equal(events.length,2*total,'Missing or repeated cell results');
  for (const doc of docs) for (const col of fields) {
    const matches = c => c.document_id === doc && c.column_index === col.index;
    const cell = cells.find(matches), steps = events.filter(matches);
    assert.deepEqual(steps.map(e => e.status),['generating','done']);
    assert.ok(cell?.status === 'done' && cell.content?.summary?.trim() &&
      cell.content.summary === steps[1].content?.summary && cell.content.flag === steps[1].content.flag,
      'Missing or inconsistent cell data');
  }
  const audit = sql(instance,`select
    count(*) filter (where event_type='tabular.grounding' and payload->>'review_id'='${id}'
      and payload->>'trigger'='generate' and payload->>'documents'='${docs.length}'
      and (payload->>'verified')::int > 0),
    count(*) filter (where event_type='llm_route' and payload->>'case_id'='${project}'
      and payload->>'decision'='allow' and payload->>'model'='${model}')
    from audit_log where id > ${current} and actor_user_id='${userId}'`);
  assert.equal(audit,'1|1','Missing table grounding or model audit');
  return (doc,index) => cells.find(c => c.document_id === doc && c.column_index === index).content;
}

export async function verifyTables(instance,item,scan) {
  assert.ok(instance.e2e && uuid.test(item.id) && uuid.test(scan.id));
  const {config} = instance;
  const {session,api} = accounts(config);
  const {token,id:userId} = await session();
  const request = api(token);
  const base = loopback(config.SUPABASE_PORT || '8800') + '/backend';
  const ctx = {request,base,token,project:item.id,userId};
  assert.ok(uuid.test(userId) && (await request('/user/profile')).data?.tabularModel === model);
  const wf = await request('/workflows','POST',{type:'tabular',title:'Ekstrakcja najmu',
    prompt_md:'Wyciągnij kluczowe dane z umów najmu.',columns_config:columns});
  assert.equal(wf.status,201,'Create workflow');
  const list = await request('/workflows?type=tabular');
  assert.ok(uuid.test(wf.data.id) && list.status === 200 && list.data.some(w =>
    w.id === wf.data.id && w.type === 'tabular' && w.title === 'Ekstrakcja najmu'));
  const [a,b] = await uploadLeases(instance,base,token,item.id);
  console.log('Verified custom workflow and two indexed lease uploads');
  const table = await generate(instance,ctx,[a,b],columns,wf.data.id);
  const value = (doc,col) => table(doc,col).summary.split('[[')[0];
  checkLeaseValues([[0,1,2,3].map(i => value(a,i)), [0,1,2,3].map(i => value(b,i))]);
  console.log('Verified 8/8 lease values, tenants, areas, rates, security and review audit');
  const ocr = (await generate(instance,ctx,[scan.id],scanColumns))(scan.id,0);
  assert.ok(/\b4\s?287\b/.test(ocr.summary.split('[[')[0]) && ocr.grounding?.status === 'verified'
    && /\[\[page:1\|\|quote:[^\]]*4287/.test(ocr.summary), 'Missing verified page 1 rent from OCR');
  console.log('Verified scan text and grounded citation in tabular review');
}

export function checkLeaseValues([a,b]) {
  assert.ok(/Acme Retail/i.test(a[0]) && /Doe Consulting/i.test(b[0]), 'Wrong tenant names');
  assert.ok(/\b86[,.]5\b/.test(a[1]) && /\b412\b/.test(b[1]), 'Wrong lease areas');
  assert.ok(/\b24[,.]50?\b/.test(a[2]) && /\b15[,.]90?\b/.test(b[2])
    && [a,b].every(row => /EUR|€/i.test(row[2])), 'Wrong rents');
  assert.ok(/45\s?000/.test(a[3]) && /gwarancj|guarantee/i.test(a[3])
    && /depozyt|deposit|kaucj/i.test(b[3]) && /3|trzy|trzech|three/i.test(b[3]), 'Wrong securities');
}
