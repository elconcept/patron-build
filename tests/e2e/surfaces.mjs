import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { accounts } from '../../runtime/accounts.mjs';
import { chatTurn } from './chat.mjs';

// smoke:surfaces starts its own desktop database with vectors disabled.
// Detect changes to its coverage while exercising the server via Compose.
export function checkSurfaces(completed,source = readFileSync('patron/backend/scripts/smoke-surfaces.ts','utf8')) {
  const chapters = [...source.matchAll(/^\s*\/\/ -+ (\d+\. .+?) -+$/gm)].map(m => m[1]);
  assert.deepEqual(chapters,[
    '1. TABULAR REVIEW','2. WORKFLOWS','3. GENEROWANIE DOKUMENTU (chat -> generate_docx)',
    '4. RESEARCH + GROUNDING CYTATOW MCP (ADR-0146)','5. DRAFT/REFINE',
  ],'Check the updated upstream smoke scenarios');
  assert.ok(source.includes('report("upload+index 2 umow"'));
  assert.deepEqual([...completed].sort(),['docx','research','skills','tables','templates','workflows'],
    'Missing or repeated server scenario');
}

const url = 'https://www.saos.org.pl/judgments/244282';
const key = 'saos|get_judgment|' + url;
const sentence = 'Do określenia własnego kursu kupna i sprzedaży waluty w Tabeli Bank stosuje odchylenia od średniego kursu danej waluty, określonej przez NBP.';

export function verifyGrounding({tools,events,annotations,text}) {
  assert.ok(tools.saos__get_judgment >= 1
    && events.some(e => e.type === 'tool_call_start' && e.name === 'saos__get_judgment'));
  assert.ok(text.includes('I CSK 1049/14') && text.replace(/\s+/gu,' ').includes(sentence),
    'Incorrect Supreme Court case number or quoted text');
  const one = (list,type) => {
    const found = list.filter(e => e.type === type);
    assert.equal(found.length,1,'Missing or duplicate ' + type);
    return found[0];
  };
  const {citations} = one(events,'mcp_citations');
  assert.equal(citations.length,1);
  const [card] = citations;
  assert.ok(card.source === 'mcp' && card.server === 'saos' && card.tool === 'get_judgment'
    && card.url === url && card.metadata.saos_id === 244282 && card.metadata.court_type === 'SUPREME'
    && card.metadata.case_number === 'I CSK 1049/14');
  const report = one(events,'mcp_grounding');
  const {quotes,perCitation,summary} = report;
  assert.ok(!report.error && summary.sources >= 1);
  assert.deepEqual(summary,{quotes:1,green:1,yellow:0,red:0,sources:summary.sources,cards:1});
  assert.deepEqual(perCitation,{[key]:{verdict:'green',reason:'quote_found',matched:1}});
  const q = quotes[0];
  assert.ok(quotes.length === 1 && q.verdict === 'green' && q.status === 'ZWERYFIKOWANY'
    && q.ratio === 0 && q.quote.replace(/\s+/gu,' ') === sentence && q.citationKey === key
    && q.source.server === 'saos' && q.source.tool === 'get_judgment');
  assert.deepEqual(one(annotations,'mcp_citation'),{...card,type:'mcp_citation',grounding:perCitation[key]});
  assert.deepEqual(one(annotations,'mcp_grounding'),{type:'mcp_grounding',quotes,summary});
}

export async function verifyResearch(instance) {
  assert.ok(instance.e2e, 'Expected E2E stack');
  const {api,session} = accounts(instance.config);
  const {token} = await session();
  const result = await api(token)('/connectors');
  assert.equal(result.status,200);
  assert.ok(result.data.connectors.some(c => c.name === 'saos' && c.enabled && !c.gateway));
  const turn = await chatTurn(instance,{
    prompt:'Użyj narzędzia saos__get_judgment z liczbowym id 244282. To sprawa klauzuli spreadu walutowego. Korzystaj wyłącznie z tego orzeczenia. Podaj sygnaturę Sądu Najwyższego, a następnie jako osobny blok cytatu Markdown (wiersz zaczynający się od > ) przepisz dosłownie pierwsze pełne zdanie z treści kwestionowanej klauzuli, w którym mowa o średnim kursie NBP. Nie dodawaj cudzysłowów, przypisów, parafrazy ani komentarza. Bez innych narzędzi.',
  });
  verifyGrounding(turn);
  console.log('Verified SAOS judgment, case number, exact quote, green verdict, saved source and audit');
}
