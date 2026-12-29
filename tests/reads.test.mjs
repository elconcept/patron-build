import { test } from 'node:test';
import assert from 'node:assert/strict';
import reads from './e2e/reads.cjs';

const judgment = {
  text: 'Wyrok SN I CSK 1049/14 ...',
  citations: [{
    source: 'mcp', server: 'saos', tool: 'get_judgment',
    url: 'https://www.saos.org.pl/judgments/244282',
    metadata: { saos_id: 244282, case_number: 'I CSK 1049/14', court_type: 'SUPREME' },
  }],
};

test('saos__get_judgment accepts the expected public fields', () => {
  reads.verifyRead('saos__get_judgment', judgment);
});

test('saos__get_judgment rejects isError', () => {
  assert.throws(() => reads.verifyRead('saos__get_judgment', { ...judgment, isError: true }));
});

test('saos__get_judgment rejects empty text', () => {
  assert.throws(() => reads.verifyRead('saos__get_judgment', { ...judgment, text: '' }));
});

test('saos__get_judgment rejects empty citations', () => {
  assert.throws(() => reads.verifyRead('saos__get_judgment', { ...judgment, citations: [] }));
});

test('saos__get_judgment rejects wrong source server', () => {
  assert.throws(() => reads.verifyRead('saos__get_judgment', {
    ...judgment,
    citations: [{ ...judgment.citations[0], server: 'nsa' }],
  }));
});

test('saos__get_judgment rejects wrong metadata', () => {
  assert.throws(() => reads.verifyRead('saos__get_judgment', {
    ...judgment,
    citations: [{ ...judgment.citations[0], metadata: { saos_id: 1 } }],
  }));
});

test('unknown tool is rejected', () => {
  assert.throws(() => reads.verifyRead('brak__narzedu', judgment));
});

const act = {
  text: 'Kodeks cywilny ... DU/1964/93 ...',
  citations: [{
    source: 'mcp', server: 'isap', tool: 'get_act',
    url: 'https://isap.sejm.gov.pl/isap.nsf/DocDetails.xsp?id=WDU19640160093',
    metadata: { eli: 'DU/1964/93' },
  }],
};

test('isap__get_act accepts the expected public fields', () => {
  reads.verifyRead('isap__get_act', act);
});

const gdpr = {
  text: 'GDPR Artykul 33 CELEX: 32016R0679 Notification of a personal data breach to the supervisory authority 72 hours',
  citations: [],
  structured: { citations: [{ celex_id: '32016R0679', regulation: 'GDPR', article_number: '33' }] },
};

test('eu-compliance__eu_article accepts GDPR article 33', () => {
  reads.verifyRead('eu-compliance__eu_article', gdpr);
});

test('eu-compliance__eu_article rejects another article', () => {
  assert.throws(() => reads.verifyRead('eu-compliance__eu_article', {
    ...gdpr,
    structured: { citations: [{ ...gdpr.structured.citations[0], article_number: '34' }] },
  }));
});

test('structured.error_code is rejected', () => {
  assert.throws(() => reads.verifyRead('saos__get_judgment', {
    ...judgment,
    structured: { error_code: 'NOT_FOUND' },
  }));
});

const extra = [
  ['nsa__get_judgment','III OSK 1377/23 (7E50984BB7)',
    'https://orzeczenia.nsa.gov.pl/doc/7E50984BB7',
    {case_number:'III OSK 1377/23',doc_id:'7E50984BB7'}, {case_number:'III OSK 1376/23'}],
  ['krs__get_entity','ORLEN, KRS 0000028860',
    'https://wyszukiwarka-krs.ms.gov.pl/',
    {krs:'0000028860',nazwa:'ORLEN SPÓŁKA AKCYJNA'}, {nazwa:'INNY PODMIOT'}],
  ['eureka__get_interpretation','0113-KDIPT1-3.4012.999.2026.2.KF komornik i VAT',
    'https://eureka.mf.gov.pl/informacje/podglad/726860',
    {eureka_id:'726860',signature:'0113-KDIPT1-3.4012.999.2026.2.KF'}, {eureka_id:'726861'}],
];
for (const [name,text,url,metadata,wrong] of extra) {
  test(name + ' requires matching facts and a source', () => {
    const [server,tool] = name.split('__');
    const card = {source:'mcp',server,tool,url,metadata,snippet:'Fragment treści przykładowego dokumentu publicznego'};
    const check = (text,card) => reads.verifyRead(name,{text,citations:[card]});
    check(text,card);
    assert.throws(() => check(text,{...card,url:'https://example.invalid/'}));
    assert.throws(() => check(text.replace(metadata.case_number,wrong.case_number),
      {...card,metadata:{...metadata,...wrong}}));
  });
}

test('probe fails closed for an absent tool, invalid protocol and thrown errors', async () => {
  const calls = [];
  const status = await reads.probe({
    getMcpTools:async () => Object.keys(reads.operations).filter(name => name !== 'nsa__get_judgment')
      .map(name => ({function:{name}})),
    runMcpTool:async name => {
      calls.push(name);
      if (name === 'saos__get_judgment') return judgment;
      if (name === 'krs__get_entity') throw new Error('test failure');
      if (name === 'isap__get_act') return {...act,isError:true};
      return null;
    },
  });
  assert.equal(calls.includes('nsa__get_judgment'),false);
  assert.deepEqual(Object.keys(status),Object.keys(reads.operations));
  assert.deepEqual(Object.keys(status).filter(k => status[k]),['saos__get_judgment']);
  assert.ok(Object.values(status).every(value => typeof value === 'boolean'));
});

test('probe rejects duplicate tool registrations', async () => {
  const entry = {function:{name:'saos__get_judgment'}};
  const status = await reads.probe({
    getMcpTools:async () => [entry,entry],
    runMcpTool:async () => judgment,
  });
  assert.equal(status.saos__get_judgment,false);
});

test('eu-sparql requires the CELEX, date and document type from EUR-Lex', () => {
  const name = 'eu-sparql__search_by_celex';
  const text = 'CELEX: 32016R0679 Data : 2016-04-27 | Typ: REG';
  const metadata = {celex:'32016R0679',publication_date:'2016-04-27',document_type:'REG'};
  const card = {source:'mcp',server:'eu-sparql',tool:'search_by_celex',metadata,
    url:'https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32016R0679'};
  const check = (text,card) => reads.verifyRead(name,{text,citations:[card]});
  check(text,card);
  for (const change of [{celex:'32016R0678'},{publication_date:'2016-04-28'},{document_type:'DIR'}]) {
    assert.throws(() => check(text,{...card,metadata:{...metadata,...change}}));
  }
  assert.throws(() => check(text,{...card,url:'https://example.invalid/'}));
  assert.throws(() => check('CELEX: 32016R0679',card));
});

test('Repertorium requires the Supreme Court judgment and date, a query echo cannot pass', () => {
  const name = 'repertorium__search_law';
  const query = 'I CSK 1049/14';
  const answer = {document_id:'saos:244282',title:query,date:'2016-01-22',court:'Sąd Najwyższy'};
  const ok = {text:JSON.stringify({results:[answer]}),citations:[]};
  reads.verifyRead(name,ok);
  for (const invalid of [
    {...ok,text:query},
    {...ok,text:'No results',structured:{error:'No match'}},
    {...ok,text:ok.text.replace('2016-01-22','2016-01-23')},
    {...ok,text:ok.text.replace(query,'I CSK 1048/14')},
    {...ok,text:ok.text.replace('saos:244282','saos:1').replace('Sąd Najwyższy','inny sąd')},
    {...ok,isError:true},
    {...ok,text:JSON.stringify({error:'upstream_error',query:answer})},
  ]) assert.throws(() => reads.verifyRead(name,invalid));
});
