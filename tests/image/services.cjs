// Exercise the running backend, leaving both its auth guard and storage SDK intact.
const http = require('node:http');
const { once } = require('node:events');
const assert = require('node:assert/strict');

async function main() {
  const calls = [];
  let object;
  const server = http.createServer(async (req, res) => {
    const { pathname, searchParams } = new URL(req.url, 'http://localhost');
    calls.push(req.method + ' ' + pathname);
    const user = '00000000-0000-4000-8000-000000000001';
    if (pathname === '/patron/test.txt') {
      assert.match(req.headers.authorization, /^AWS4-HMAC-SHA256 /);
      if (req.method === 'PUT') {
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        object = Buffer.concat(chunks);
      } else if (req.method === 'GET') return res.end(object);
      else if (req.method === 'DELETE') object = undefined;
      return res.end();
    }
    res.setHeader('content-type','application/json');
    assert.equal(req.headers.apikey, process.env.SUPABASE_SECRET_KEY);
    if (pathname === '/auth/v1/user') {
      assert.equal(req.headers.authorization, 'Bearer synthetic-session');
      return res.end(JSON.stringify({id:user,email:'smoke@example.invalid'}));
    }
    assert.equal(searchParams.get('user_id'), 'eq.' + user);
    if (pathname === '/rest/v1/user_profiles') {
      return res.end(JSON.stringify([{
        display_name:'Test', credits_reset_date:'2099-01-01T00:00:00.000Z', tier:'Free',
        organisation:null, message_credits_used:0, tabular_model:null,
      }]));
    }
    assert.equal(pathname, '/rest/v1/user_api_keys');
    res.end('[]');
  });
  server.listen(8000,'127.0.0.1');
  await once(server, 'listening');
  try {
    const url = 'http://127.0.0.1:3001/user/profile';
    assert.equal((await fetch(url)).status,401);
    assert.deepEqual(calls, []);
    const response = await fetch(url,{headers:{authorization:'Bearer synthetic-session'}});
    assert.equal(response.status,200);
    const profile = await response.json();
    assert.equal(profile.displayName,'Test');
    const chat = process.env.PATRON_DEFAULT_MODEL || undefined;
    const llm = require('./dist/lib/llm');
    assert.equal(profile.defaultChatModel, chat);
    assert.equal(Object.hasOwn(profile, 'defaultChatModel'), Boolean(chat));
    assert.equal(llm.DEFAULT_MAIN_MODEL, chat ?? 'openrouter/google/gemini-3-flash-preview');
    assert.equal(llm.DEFAULT_TITLE_MODEL,'openrouter/google/gemini-3-flash-preview');
    assert.equal(llm.DEFAULT_TABULAR_MODEL,'openrouter/google/gemini-3-flash-preview');
    assert.equal(profile.tabularModel,'openrouter/google/gemini-3-flash-preview');
    assert.equal(profile.modelCatalog,process.env.PATRON_MODELS || undefined);
    assert.equal(Object.hasOwn(profile, 'modelCatalog'), Boolean(process.env.PATRON_MODELS));
    assert.ok(!JSON.stringify(profile).includes('synthetic-'));
    const storage = require('./dist/lib/storage');
    const key = 'test.txt';
    await storage.uploadFile(key, new TextEncoder().encode('test object').buffer, 'text/plain');
    assert.equal(object.toString(),'test object');
    const signed = new URL(await storage.getSignedUrl(key));
    assert.equal(signed.origin, process.env.R2_ENDPOINT_URL);
    assert.equal(signed.pathname,'/patron/test.txt');
    assert.ok(signed.searchParams.has('X-Amz-Signature'));
    assert.equal(Buffer.from(await storage.downloadFile(key)).toString(), 'test object');
    assert.equal(await storage.deleteFile(key), true);
    assert.equal(object, undefined);
    assert.deepEqual(calls, [
      'GET /auth/v1/user', 'GET /rest/v1/user_profiles', 'GET /rest/v1/user_api_keys',
      'PUT /patron/test.txt', 'GET /patron/test.txt', 'DELETE /patron/test.txt',
    ]);
    console.log('Auth, profile, catalog and S3 requests verified on loopback');
  } finally {
    server.closeAllConnections();
    server.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
