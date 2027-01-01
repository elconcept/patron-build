const assert = require('node:assert/strict');
const { setTimeout: delay } = require('node:timers/promises');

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

const bundled = Object.freeze(['saos', 'nsa', 'isap', 'krs', 'eu-compliance', 'eureka', 'eu-sparql']);
// External Polish/EU public portals whose live uptime is outside our control.
// Local eu-compliance corpus and Repertorium are never treated as external outages.
const externalPublicPortals = Object.freeze(['saos', 'nsa', 'isap', 'krs', 'eureka', 'eu-sparql']);

const OUTAGE_RE = /\[upstream_error\]|socket disconnected|ECONNRESET|ECONNREFUSED|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|UND_ERR_|fetch failed|empty reply|ERR_EMPTY_RESPONSE|timed?\s*out|abort(?:ed)?|HTTP\s*50[234]\b|\b50[234]\s+(?:Bad Gateway|Service Unavailable|Gateway Timeout)/i;

function isExternalOutage(server, message) {
  return externalPublicPortals.includes(server) && OUTAGE_RE.test(String(message ?? ''));
}

function redact(text) {
  return String(text ?? '')
    .replace(/\/mcp\/[A-Za-z0-9._-]+/g, '/mcp/<REDACTED>')
    .replace(/(?:token|key|secret|authorization)[=:\s]+\S+/gi, '<REDACTED>');
}

function verifyRead(name, result) {
  assert.ok(Object.hasOwn(operations,name), `Unknown operation ${name}`);
  assert.ok(result && typeof result === 'object', `Empty MCP result for ${name}`);
  assert.ok(!result.isError, `external_isError: ${redact(result.text || JSON.stringify(result.structured ?? {}))}`);
  const {text,structured,citations} = result;
  assert.ok(typeof text === 'string' && text.trim() && Array.isArray(citations),
    `Malformed MCP response shape for ${name}`);
  assert.ok(!structured?.error && !structured?.error_code,
    `structured_error: ${redact(structured?.error || structured?.error_code)}`);
  const [server,tool] = name.split('__');
  if (server === 'repertorium') {
    const body = text + '\n' + JSON.stringify(structured ?? {});
    assert.ok(!/"(?:error|error_code)"\s*:\s*["{]/i.test(body), `repertorium error payload: ${redact(body.slice(0, 400))}`);
    assert.ok(/\bI CSK 1049\/14\b/.test(body) && /\b2016-01-22\b/.test(body)
      && /\b(?:saos:244282|Sąd Najwyższy)\b/u.test(body),
      `repertorium verification mismatch for I CSK 1049/14`);
    return;
  }
  if (server === 'eu-compliance') {
    const [article] = structured.citations;
    assert.ok(article.regulation === 'GDPR' && article.article_number === '33'
      && article.celex_id === '32016R0679' && text.includes('32016R0679')
      && text.includes('Notification of a personal data breach') && text.includes('72 hours'));
    return;
  }
  assert.equal(citations.length,1);
  const [card] = citations;
  assert.ok(card.source === 'mcp' && card.server === server && card.tool === tool);
  const {metadata:meta,url} = card;
  switch (server) {
    case 'saos':
      assert.ok(meta.saos_id === 244282 && meta.case_number === 'I CSK 1049/14' && meta.court_type === 'SUPREME'
        && url === 'https://www.saos.org.pl/judgments/244282' && text.includes(meta.case_number));
      break;
    case 'nsa':
      assert.ok(meta.doc_id === '7E50984BB7' && url === 'https://orzeczenia.nsa.gov.pl/doc/7E50984BB7'
        && meta.case_number === 'III OSK 1377/23' && text.includes(meta.case_number)
        && card.snippet?.trim().length > 30 && text.includes('7E50984BB7'));
      break;
    case 'isap':
      assert.ok(meta.eli === 'DU/1964/93' && text.includes(meta.eli) && text.includes('Kodeks cywilny')
        && url.startsWith('https://isap.sejm.gov.pl/isap.nsf/DocDetails.xsp?'));
      break;
    case 'krs':
      assert.ok(meta.krs === '0000028860' && meta.nazwa === 'ORLEN SPÓŁKA AKCYJNA'
        && url.startsWith('https://wyszukiwarka-krs.ms.gov.pl/') && text.includes(meta.krs) && text.includes('ORLEN'));
      break;
    case 'eureka':
      assert.ok(meta.eureka_id === '726860' && meta.signature === '0113-KDIPT1-3.4012.999.2026.2.KF'
        && text.includes(meta.signature) && /komornik/i.test(text) && /VAT/.test(text)
        && url === 'https://eureka.mf.gov.pl/informacje/podglad/726860');
      break;
    case 'eu-sparql':
      assert.ok(meta.celex === '32016R0679' && meta.document_type === 'REG' && meta.publication_date === '2016-04-27'
        && url === 'https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32016R0679'
        && text.includes('CELEX: 32016R0679') && text.includes('Typ: REG') && text.includes(meta.publication_date));
      break;
    default: assert.fail('Unexpected server');
  }
}

async function probe(mcp, targetOperations = operations, { retries = 3, backoffMs = 2000, includeDiagnostics = false } = {}) {
  const available = (await mcp.getMcpTools()).map(tool => tool.function.name);
  const status = {};
  const errors = {};
  const kinds = {};
  for (const [name,args] of Object.entries(targetOperations)) {
    const [server] = name.split('__');
    const registeredCount = available.filter(tool => tool === name).length;
    if (registeredCount !== 1) {
      status[name] = false;
      kinds[name] = 'tool_not_registered';
      const serverTools = available.filter(t => t.startsWith(server + '__'));
      const gw = typeof mcp.getGatewayState === 'function' ? mcp.getGatewayState(server) : null;
      const gwInfo = gw ? ` gateway=${gw.gatewayAction}/${gw.approval}/registered=${gw.registered}` : '';
      errors[name] = `tool_not_registered: expected 1 registration for ${name}, found ${registeredCount} (server tools: [${serverTools.join(', ')}]${gwInfo})`;
      continue;
    }
    const maxAttempts = externalPublicPortals.includes(server) ? Math.max(1, retries) : 1;
    let result;
    let callErr = null;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      callErr = null;
      try {
        result = await mcp.runMcpTool(name,args);
      } catch (err) {
        callErr = err;
        break;
      }
      if (!result?.isError) break;
      const detail = redact(result.text || JSON.stringify(result.structured ?? {}));
      if (!isExternalOutage(server, detail) || attempt === maxAttempts) break;
      await delay(backoffMs * attempt);
    }
    if (callErr) {
      status[name] = false;
      kinds[name] = 'call_threw';
      errors[name] = `call_threw: ${callErr?.name || 'Error'}: ${redact(callErr?.message)}`;
      continue;
    }
    if (result?.isError) {
      const detail = redact(result.text || JSON.stringify(result.structured ?? {}));
      const outage = isExternalOutage(server, detail);
      status[name] = false;
      kinds[name] = outage ? 'external_outage' : 'external_isError';
      errors[name] = `${kinds[name]} (after ${maxAttempts} attempt${maxAttempts > 1 ? 's' : ''}): ${detail}`;
      continue;
    }
    try {
      verifyRead(name,result);
      status[name] = true;
    } catch (err) {
      status[name] = false;
      kinds[name] = 'verify_failed';
      errors[name] = `verify_failed: ${redact(err?.message)}`;
    }
  }
  if (includeDiagnostics && Object.keys(errors).length) status._errors = errors;
  if (includeDiagnostics && Object.keys(kinds).length) status._kinds = kinds;
  return status;
}

module.exports = {operations,probe,verifyRead,bundled,externalPublicPortals,isExternalOutage};
if ((process.argv[1] === '-' || process.argv[1]?.endsWith('reads.cjs')) && ['--reads','--report'].includes(process.argv[2])) {
  for (const key of ['log','warn','info','debug','error']) console[key] = () => {};
  const reportMode = process.argv[2] === '--report';
  probe(require('./dist/lib/mcp'), operations, { includeDiagnostics: reportMode }).then(status => {
    const ok = reportMode || Object.keys(operations).every(k => status[k] === true);
    process.stdout.write(JSON.stringify(status)+'\n', () => process.exit(ok ? 0 : 1));
  },() => process.exit(1));
}
