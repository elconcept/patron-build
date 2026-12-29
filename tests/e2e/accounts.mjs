import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { accounts } from '../../runtime/accounts.mjs';

export async function verifyAccounts({admin, other, rest}) {
  for (const api of [admin,other]) {
    assert.equal((await api('/user/profile')).status,200);
    const skills = await api('/skills');
    assert.equal(skills.status,200);
    assert.equal(skills.data.builtin.length,3);
  }
  const gateway = '/connectors/eu-sparql/gateway';
  assert.equal((await admin(gateway)).status,200);
  assert.equal((await other(gateway)).status,403);
  const tabularModel = 'openrouter/openrouter/free';
  const edited = await other('/user/profile','PATCH',{displayName:'Próba 033',tabularModel});
  assert.equal(edited.status,200);
  assert.ok(edited.data.tabularModel === tabularModel && edited.data.displayName === 'Próba 033');
  assert.ok((await admin('/user/profile')).data.displayName !== 'Próba 033');
  for (const table of ['user_profiles','installed_skills']) {
    for (const signedIn of [false,true]) {
      const result = await rest(table,signedIn);
      assert.equal(result.status,signedIn ? 403 : 401,table + ' status');
      assert.ok(result.data?.code === '42501',table + ' ACL');
    }
  }

  const path = '/user/api-keys';
  const save = (provider,api_key) => other(path + '/' + provider,'PUT',{api_key});
  const providers = ['claude','openai','gemini','openrouter'];
  const initial = await other(path);
  assert.equal(initial.status,200);
  assert.ok(providers.every(key => initial.data.sources[key] === null), 'Requires fresh stack before operator keys');
  for (const key of providers) {
    const value = 'synthetic-' + randomBytes(24).toString('hex');
    const saved = await save(key,value);
    assert.equal(saved.status,200,key);
    assert.ok(saved.data.sources[key] === 'user' && saved.data[key] === true);
    assert.ok(!JSON.stringify(saved.data).includes(value));
  }
  assert.equal((await save('other','synthetic')).status,400);
  const own = await other(path), separate = await admin(path);
  assert.ok(providers.every(key => own.data.sources[key] === 'user' && separate.data.sources[key] === null));
  for (const key of providers) {
    const cleared = await save(key,null);
    assert.equal(cleared.status,200);
    assert.ok(cleared.data.sources[key] === null && cleared.data[key] === false);
  }
  console.log('Studio and Patron login, profiles, operator access, key CRUD and PostgREST ACL verified');
}

export async function checkAccounts(config) {
  const { operator, api, rest, temporaryUser } = accounts(config);
  const admin = await operator();
  assert.ok(admin.id === (await operator()).id,'Operator identity changed');
  await temporaryUser(async user => {
    assert.ok(user.id !== admin.id);
    await verifyAccounts({admin:api(admin.token),other:api(user.token),rest:rest(user.token)});
  });
}
