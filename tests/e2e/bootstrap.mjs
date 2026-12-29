import assert from 'node:assert/strict';
import { accounts, loopback } from '../../runtime/accounts.mjs';
import { connectors } from '../../tools/sources.mjs';
import { approvalFor } from '../../runtime/connectors.mjs';

export async function verifyBootstrap({compose,config}) {
  const {operator,api} = accounts(config);
  const identity = await operator();
  const request = api(identity.token);
  const {data} = await request('/connectors');
  const expected = [...connectors,'repertorium'];
  assert.equal(data.connectors.length,expected.length);
  for (const name of expected) {
    const item = data.connectors.find(item => item.name === name);
    assert.ok(item?.enabled && !item.gateway, 'Inactive ' + name);
    if (name === 'repertorium') assert.equal(item.chatTools,true);
    const result = await request('/connectors/' + name + '/gateway');
    assert.equal(result.status,200,name);
    if (['repertorium','eu-sparql'].includes(name)) assert.equal(approvalFor(name,result.data),null);
    else assert.ok(['allowed','audit'].includes(result.data.gatewayAction));
  }
  const audit = compose('exec','-T','db','psql','-XAt','--set','ON_ERROR_STOP=1','-U','postgres','-c',`
    select payload->>'server_name', count(*) from public.audit_log
    where event_type='mcp_security.gateway'
      and payload->'operator_approval'->>'source'='operator_ui'
      and payload->'operator_approval'->>'status'='approved'
      and actor_user_id is not null
    group by 1 order by 1`);
  assert.equal(audit,'eu-sparql|1\nrepertorium|1\n');
  await verifyWeb(config);
  console.log('Verified operator, cloud flags, proxy, eight scans and two audited approvals');
}

export async function verifyWeb(config) {
  const {operator} = accounts(config);
  const identity = await operator();
  const request = accounts(config).api(identity.token);
  const gateway = loopback(config.SUPABASE_PORT || '8800');
  const profile = await fetch(gateway + '/backend/user/profile',{
    headers:{authorization:'Bearer ' + identity.token, origin:config.FRONTEND_URL},redirect:'error',
  });
  assert.equal(profile.status,200);
  assert.ok(profile.headers.get('access-control-allow-origin') === config.FRONTEND_URL);
  const flags = (await request('/api/config/egress')).data;
  assert.ok(flags.us_providers.allowed && flags.privileged_cloud.allowed);
  const page = await fetch(loopback(config.FRONTEND_PORT || '3100') + '/', {redirect:'manual'});
  const csp = page.headers.get('content-security-policy');
  const origin = new URL(config.NEXT_PUBLIC_API_BASE_URL).origin;
  assert.ok(csp?.split(';').some(rule => rule.trim().startsWith('connect-src ')
    && rule.split(/\s+/).includes(origin)), 'Missing shared API origin in CSP');
  console.log('Verified session, CORS, CSP, shared API and cloud flags');
}
