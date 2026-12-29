// Feed this file to node on stdin inside the running backend. Only fixed
// operation names and booleans leave the process, never MCP URLs or results.
const assert = require('node:assert/strict');

const operations = {
  saos__get_judgment: {id:244282},
  nsa__get_judgment: {doc_id:'7E50984BB7'},
  isap__get_act: {eli:'DU/1964/93'},
  krs__get_entity: {krs:'0000028860'},
  'eu-compliance__eu_article': {regulation:'GDPR',article_number:'33'},
  eureka__get_interpretation: {id:726860},
  'eu-sparql__search_by_celex': {celex:'32016R0679',lang:'PL'},
  repertorium__search_law: {query:'I CSK 1049/14',jurisdiction:'pl',limit:1},
};

function verifyRead(name, result) {
  assert.ok(Object.hasOwn(operations,name) && result && !result.isError);
  const {text,structured,citations} = result;
  assert.ok(typeof text === 'string' && text.trim() && Array.isArray(citations));
  assert.ok(!structured?.error && !structured?.error_code);
  const [server,tool] = name.split('__');
  if (server === 'repertorium') {
    // The query contains neither the date nor the source identifier. Check
    // independent facts from SAOS, including for a text-only MCP response.
    const body = text + '\n' + JSON.stringify(structured ?? {});
    assert.ok(!/"(?:error|error_code)"\s*:\s*["{]/i.test(body));
    assert.ok(/\bI CSK 1049\/14\b/.test(body) && /\b2016-01-22\b/.test(body)
      && /\b(?:saos:244282|Sąd Najwyższy)\b/u.test(body));
    return;
  }
  if (server === 'eu-compliance') {
    // This server supplies eur_lex_url instead of a normalized MCP card.
    const [article] = structured.citations;
    assert.ok(article.regulation === 'GDPR' && article.article_number === '33'
      && article.celex_id === '32016R0679' && text.includes('32016R0679')
      && text.includes('Notification of a personal data breach') && text.includes('72 hours'));
    return;
  }
  assert.equal(citations.length,1);
  const [card] = citations;
  assert.ok(card.source === 'mcp' && card.server === server && card.tool === tool);
  const {metadata:m,url} = card;
  switch (server) {
    case 'saos':
      assert.ok(m.saos_id === 244282 && m.case_number === 'I CSK 1049/14' && m.court_type === 'SUPREME'
        && url === 'https://www.saos.org.pl/judgments/244282' && text.includes(m.case_number));
      break;
    case 'nsa':
      assert.ok(m.doc_id === '7E50984BB7' && url === 'https://orzeczenia.nsa.gov.pl/doc/7E50984BB7'
        && m.case_number === 'III OSK 1377/23' && text.includes(m.case_number)
        && card.snippet?.trim().length > 30 && text.includes('7E50984BB7'));
      break;
    case 'isap':
      assert.ok(m.eli === 'DU/1964/93' && text.includes(m.eli) && text.includes('Kodeks cywilny')
        && url.startsWith('https://isap.sejm.gov.pl/isap.nsf/DocDetails.xsp?'));
      break;
    case 'krs':
      assert.ok(m.krs === '0000028860' && m.nazwa === 'ORLEN SPÓŁKA AKCYJNA'
        && url.startsWith('https://wyszukiwarka-krs.ms.gov.pl/') && text.includes(m.krs) && text.includes('ORLEN'));
      break;
    case 'eureka':
      assert.ok(m.eureka_id === '726860' && m.signature === '0113-KDIPT1-3.4012.999.2026.2.KF'
        && text.includes(m.signature) && /komornik/i.test(text) && /VAT/.test(text)
        && url === 'https://eureka.mf.gov.pl/informacje/podglad/726860');
      break;
    case 'eu-sparql':
      assert.ok(m.celex === '32016R0679' && m.document_type === 'REG' && m.publication_date === '2016-04-27'
        && url === 'https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32016R0679'
        && text.includes('CELEX: 32016R0679') && text.includes('Typ: REG') && text.includes(m.publication_date));
      break;
    default: assert.fail('Unexpected server');
  }
}

async function probe(mcp) {
  const available = (await mcp.getMcpTools()).map(t => t.function.name);
  const status = {};
  for (const [name,args] of Object.entries(operations)) {
    try {
      assert.equal(available.filter(tool => tool === name).length,1);
      const result = await mcp.runMcpTool(name,args);
      verifyRead(name,result);
      status[name] = true;
    } catch { status[name] = false; }
  }
  return status;
}

module.exports = {operations,probe,verifyRead};
if (process.argv[1] === '-' && ['--reads','--report'].includes(process.argv[2])) {
  for (const key of ['log','warn','info','debug','error']) console[key] = () => {};
  probe(require('./dist/lib/mcp')).then(status => {
    // In report mode the host enforces completeness and names the failed
    // operation. A standalone probe exits non-zero for any failed operation.
    const ok = process.argv[2] === '--report' || Object.values(status).every(Boolean);
    process.stdout.write(JSON.stringify(status)+'\n', () => process.exit(ok ? 0 : 1));
  },() => process.exit(1));
}
