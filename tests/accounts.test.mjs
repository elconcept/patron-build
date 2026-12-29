import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { accounts } from '../runtime/accounts.mjs';

test('local setup makes one request per connection across backend restarts, including HTTP 429', async t => {
  const calls = [];
  const server = createServer((request,response) => {
    calls.push([request.method, request.headers.connection]);
    request.resume();
    response.writeHead(request.method === 'POST' ? 429 : 200,
      {'content-type':'application/json','retry-after':'3600'});
    response.end('{}');
  });
  t.after(() => server.close());
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const api = accounts({BACKEND_PORT:String(server.address().port)}).api('synthetic');
  const result = await api('/connectors/repertorium/chat','POST',{enabled:true});
  assert.equal(result.status,429);
  assert.equal(result.retryAfter,3600);
  assert.equal((await api('/connectors')).status,200);
  assert.deepEqual(calls,[['POST','close'],['GET','close']]);
});
