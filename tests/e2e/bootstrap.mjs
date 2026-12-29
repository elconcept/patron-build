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
  const approvals = {};
  assert.equal(data.connectors.length,expected.length);
  for (const name of expected) {
    const item = data.connectors.find(item => item.name === name);
    assert.ok(item?.enabled && !item.gateway, 'Inactive ' + name);
    if (name === 'repertorium') assert.equal(item.chatTools,true);
    const result = await request('/connectors/' + name + '/gateway');
    assert.equal(result.status,200,name);
    if (['repertorium','eu-sparql'].includes(name)) approvals[name] = result.data;
    else assert.ok(['allowed','audit'].includes(result.data.gatewayAction));
  }
  assert.deepEqual(Object.keys(approvals).sort(),['eu-sparql','repertorium']);
  verifyApprovals(compose,identity.id,approvals);
  await verifyWeb(config);
  console.log('Verified operator, cloud flags, proxy, eight scans and two audited approvals');
}

export function verifyApprovals(compose,operatorId,scans) {
  const audit = compose('exec','-T','db','psql','-XAt','--set','ON_ERROR_STOP=1','-U','postgres','-c',`
    select payload->>'server_name', actor_user_id, decision->>'source', decision->>'status',
      decision->>'gateway_action', decision->>'approval_hash', decision->>'approval_origin'
    from public.audit_log, lateral (select payload->'operator_approval' as decision) a
    where event_type='mcp_security.gateway' and decision->>'source'='operator_ui'
    order by 1`);
  const expected = Object.keys(scans).sort().map(name => {
    const scan = scans[name];
    assert.equal(approvalFor(name,scan),null);
    return [name,operatorId,'operator_ui','approved','human_review',scan.hash,scan.origin].join('|');
  });
  assert.ok(expected.length && operatorId && audit === expected.join('\n') + '\n',
    'Operator identity, approval count or scan evidence mismatch');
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
