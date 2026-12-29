// Run from /app inside the final backend image, without external networking.
const assert = require('node:assert/strict');
const http = require('node:http');
const { once } = require('node:events');
const { spawnSync } = require('node:child_process');

async function main() {
  const calls = [];
  const server = http.createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    const payload = body ? JSON.parse(body) : {};
    const auth = {};
    for (const [name, values] of Object.entries(req.headersDistinct)) {
      if (['x-api-key','authorization','x-goog-api-key'].includes(name)) auth[name] = values;
      else assert.ok(!values.join(' ').includes('synthetic-'), 'Key in another header');
    }
    assert.ok(!req.url.includes('synthetic-') && !body.includes('synthetic-'), 'Key outside headers');
    calls.push([req.method, req.url, payload.model, auth]);
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({
      content: [{type: 'text', text: 'ok'}],
      output_text: 'ok',
      choices: [{message: {content:'ok'}}],
      candidates: [{content:{role:'model', parts:[{text:'ok'}]}}],
      data:{total_credits:4, total_usage:1},
    }));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const base = 'http://127.0.0.1:' + server.address().port;
    Object.assign(process.env, {
      ANTHROPIC_BASE_URL: base + '/anthropic/',
      OPENAI_BASE_URL: base + '/openai/v1/',
      GOOGLE_GEMINI_BASE_URL: base + '/google/',
      OPENROUTER_BASE_URL: base + '/router/api/v1/',
    });
    const llm = require('./dist/lib/llm');
    const apiKeys = {
      claude:'synthetic-anthropic', openai:'synthetic-openai',
      gemini:'synthetic-gemini', openrouter:'synthetic-router',
    };
    assert.equal(new Set(Object.values(apiKeys)).size, 4, "Each provider needs its own synthetic key");
    const adapters = [
      ['claude-ci','ANTHROPIC_BASE_URL','claude'], ['gpt-ci','OPENAI_BASE_URL','openai'],
      ['gemini-ci','GOOGLE_GEMINI_BASE_URL','gemini'], ['openrouter/vendor/ci','OPENROUTER_BASE_URL','openrouter'],
    ];
    for (const [model] of adapters) {
      assert.equal(llm.resolveModel(model, 'unexpected'), model);
      assert.equal(await llm.completeText({model, apiKeys, user:'test'}), 'ok');
    }
    const router = require('./dist/lib/llm/openrouter');
    assert.equal((await router.getOpenRouterCredits(apiKeys.openrouter))?.balance, 3);
    assert.deepEqual(calls, [
      ['POST','/anthropic/v1/messages','claude-ci',{'x-api-key':[apiKeys.claude]}],
      ['POST','/openai/v1/responses','gpt-ci',{authorization:['Bearer ' + apiKeys.openai]}],
      ['POST','/google/v1beta/models/gemini-ci:generateContent',undefined,{'x-goog-api-key':[apiKeys.gemini]}],
      ['POST','/router/api/v1/chat/completions','vendor/ci',{authorization:['Bearer ' + apiKeys.openrouter]}],
      ['GET','/router/api/v1/credits',undefined,{authorization:['Bearer ' + apiKeys.openrouter]}],
    ]);
    for (const [model, variable, provider] of adapters) {
      // Other credentials are available, but must never substitute for the missing key.
      await assert.rejects(llm.completeText({model, apiKeys:{...apiKeys, [provider]:undefined}, user:'test'}),
        /API key is not configured/);
      const original = process.env[variable];
      process.env[variable] = original + '?invalid=query';
      await assert.rejects(llm.completeText({model, apiKeys, user:'test'}), new RegExp(variable + ' must be'));
      if (provider === 'openrouter') assert.equal(await router.getOpenRouterCredits(apiKeys.openrouter), null);
      process.env[variable] = original;
    }
    assert.equal(await router.getOpenRouterCredits(), null);
    await assert.rejects(llm.completeText({model:'unknown-ci', apiKeys, user:'test'}), /Unknown model id/);
    assert.equal(llm.resolveModel('unknown-ci', llm.DEFAULT_MAIN_MODEL), llm.DEFAULT_MAIN_MODEL);
    for (const name of ['PATRON_MODELS', 'PATRON_DEFAULT_MODEL']) {
      const result = spawnSync(process.execPath, ['-e', "require('./dist/lib/llm')"], {
        encoding:'utf8', env:{...process.env, [name]:'unknown-ci'}, timeout:10000,
      });
      assert.equal(result.status, 1);
      assert.match(result.stderr, new RegExp('Error: ' + name + ':'));
    }
    assert.equal(calls.length, 5, 'Invalid configuration must not send requests');
    console.log('Verified four distinct LLM credentials, OpenRouter credits and rejection cases on loopback');
  } finally {
    server.closeAllConnections();
    server.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
