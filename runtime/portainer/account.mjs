// Initial provisioning uses GoTrue Admin and Patron's own Operator routes.
import { approvalFor } from './connectors.mjs';
const { PATRON_ADMIN_EMAILS: email, PATRON_ADMIN_PASSWORD: password, SERVICE_ROLE_KEY, PUBLIC_KEY } = process.env;
const auth = 'http://api-gw:8000/auth/v1';
const stage = process.argv[2];
async function request(url, headers, body) {
  const res = await fetch(url, {
    method: body ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(90000),
    headers: { ...headers, 'content-type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, data: await res.json().catch(() => null) };
}
async function configure() {
  const login = () => request(auth + '/token?grant_type=password', { apikey: PUBLIC_KEY }, { email, password });
  let session = await login();
  if (stage === 'account' && session.status === 400 && session.data?.error_code === 'invalid_credentials') {
    const created = await request(auth + '/admin/users', {
      apikey: SERVICE_ROLE_KEY, authorization: 'Bearer ' + SERVICE_ROLE_KEY,
    }, { email, password, email_confirm: true });
    if (created.status !== 200 || !created.data?.id) {
      throw Error('Cannot create operator (HTTP ' + created.status + '). Existing credentials are never reset.');
    }
    session = await login();
  }
  if (session.status !== 200 || !session.data?.access_token) throw Error('GoTrue login HTTP ' + session.status);
  const api = (path, body) => request('http://127.0.0.1:3001' + path,
    { authorization: 'Bearer ' + session.data.access_token }, body);
  if (stage === 'account') {
    const profile = await api('/user/profile');
    if (profile.status !== 200) throw Error('Patron profile HTTP ' + profile.status);
    console.log('Operator logged in to Supabase and Patron.');
    return;
  }
  if (stage === 'enable') {
    const list = await api('/connectors');
    if (list.data?.connectors?.some(c => c.name === 'repertorium' && c.enabled && c.chatTools)) return;
    const result = await api('/connectors/repertorium/chat', { enabled: true });
    if (result.status !== 200 || !result.data?.enabled) {
      console.warn('Repertorium unavailable (HTTP ' + result.status + '). Check the connector in Patron.');
    } else if (result.data.restartRequired) process.exitCode = 10;
    return;
  }
  for (const name of ['eu-sparql', 'repertorium']) {
    const path = '/connectors/' + name + '/gateway';
    const scan = await api(path);
    if (scan.status !== 200) {
      console.warn(name + ' not scanned (HTTP ' + scan.status + '). No approval sent.');
      continue;
    }
    let body;
    try {
      body = approvalFor(name, scan.data);
    } catch {
      console.warn(name + ' requires operator review in Patron. No approval sent.');
      continue;
    }
    if (!body) continue;
    const result = await api(path + '-approval', body);
    if (!result.data?.ok) throw Error('Operator approval HTTP ' + result.status);
    console.log(name + ' approved through Patron.');
    if (result.data.restartRequired) process.exitCode = 10;
  }
}
configure().catch(error => {
  const safe = /^(Cannot create operator|GoTrue login HTTP|Patron profile HTTP|Operator approval HTTP)/;
  console.error(safe.test(error.message) ? error.message : 'Operator setup failed during ' + stage);
  process.exitCode = 1;
});
