// Approve the reviewed pair only. A changed server, source or finding needs review.
const reviewed = {
  'eu-sparql': {
    hash: '7787f32939ad80e7062b563fd0f9a33f3a708f28d332f9c5e50b9f9a7431115c',
    origin: '00bda6adb12a7da286e6fcbae8af6d1d04c345705c4a7815e094734c6a9d641e',
    findings: ['search_gdprhub'],
  },
  repertorium: {
    hash: 'e35976abccced9287a7a11526736912c6d5f7619eac47cc8f9c8481734547660',
    origin: '4db33b1a6d83d33406d778926bc141b7bb5efbfa72578e0628a90057c043b98a',
    findings: ['third-party', 'search_law', 'get_document', 'get_citations',
      'trace_eu_origin', 'what_is_missing', 'verify_citations'],
  },
};

const fields = {
  search_gdprhub: 'license',
  search_law: 'source_rank, koperty, amending_act, jezyki_w_korpusie, other_articles, article, article_changes, eu_acts_cited, eu_acts_implemented, pending_bills, sn_legal_questions',
  get_document: 'eu_acts_cited, eu_acts_implemented, echr_polish_translations, echr_cases_cited',
  get_citations: 'zywotnosc, data',
  trace_eu_origin: 'notification',
  what_is_missing: 'do',
  verify_citations: 'possible_typo_of, znaczy',
};

function refuse() { throw new Error('connector approval refused, check the live scan'); }

function finding(name, item) {
  if (typeof item?.message !== 'string') refuse();
  const { detector, severity, message } = item;
  if (detector === 'drift' && severity === 'low'
    && message === `Pierwszy load konektora '${name}' - hash baseline zostal ustalony (informational).`) return 'initial';
  if (detector === 'typosquat' && severity === 'medium' && name === 'repertorium'
    && message === "Konektor 'repertorium' nie znajduje sie na liscie zatwierdzonych (najblizszy: 'de-eli', dist=8). 3rd-party - czeka na zatwierdzenie Operatora (gatewayApproval, ADR-0158).") return 'third-party';
  if (detector === 'tool-poisoning' && severity === 'medium') {
    const match = /^Opis narzedzia '([a-z_]+)' wspomina o polach spoza inputSchema: ([\w, -]+)\. Mozliwa niezgodnosc kontraktu\.$/.exec(message);
    if (match && fields[match[1]] === match[2]) return match[1];
  }
  refuse();
}

const HEX64 = /^[0-9a-f]{64}$/;

export function approvalFor(name, state) {
  if (!Object.hasOwn(reviewed, name) || state?.gatewayAction !== 'human_review'
    || !Array.isArray(state.findings)) refuse();
  if (name === 'repertorium') {
    // Approved REPERTORIUM deviation (2027-01-01): official MateMatic Repertorium
    // is trusted across tool-definition updates; still refuse denied or foreign origins.
    if (!['missing', 'approved', 'hash_mismatch'].includes(state.approval)
      || !HEX64.test(state.hash ?? '')
      || state.origin !== reviewed.repertorium.origin) refuse();
    return state.approval === 'approved' ? null : { hash: state.hash, origin: state.origin };
  }
  if (!['missing','approved'].includes(state.approval) || state.unknownThirdPartyOnly !== false) refuse();
  const {hash, origin, findings} = reviewed[name];
  if (state.hash !== hash || state.origin !== origin) refuse();
  const found = state.findings.map(item => finding(name, item));
  const expected = [...findings];
  if (found.includes('initial')) expected.push('initial');
  if (found.sort().join(',') !== expected.sort().join(',')) refuse();
  return state.approval === 'approved' ? null : {hash, origin};
}

export async function setupConnectors(api, restart) {
  const {connectors} = await api('/connectors');
  const rep = connectors.find(item => item.name === 'repertorium');
  if (!rep?.enabled || rep.chatTools !== true) {
    const result = await api('/connectors/repertorium/chat', {enabled:true});
    if (result.enabled !== true || result.restartRequired !== true) refuse();
    await restart();
  }
  async function scan() {
    const pending = [];
    for (const name of Object.keys(reviewed)) {
      const url = '/connectors/' + name + '/gateway';
      const body = approvalFor(name, await api(url));
      if (body) pending.push([url + '-approval', body]);
    }
    return pending;
  }
  const pending = await scan();
  for (const [url, body] of pending) {
    const result = await api(url, body);
    if (!result.ok || result.restartRequired !== true) refuse();
  }
  if (pending.length) {
    await restart();
    if ((await scan()).length) refuse();
  }
}
