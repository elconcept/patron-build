// Run from /app inside the final backend image, without external networking.
const assert = require('node:assert/strict');
const http = require('node:http');
const { once } = require('node:events');

async function main() {
  const calls = [];
  const server = http.createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    const url = new URL(req.url, 'http://localhost');
    const payload = body ? JSON.parse(body) : {};
    calls.push([req.method, url.pathname, payload.model]);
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
    const apiKeys = { claude:'sample', openai:'sample', gemini:'sample', openrouter:'sample' };
    for (const model of ['claude-ci', 'gpt-ci', 'gemini-ci', 'openrouter/vendor/ci']) {
      assert.equal(llm.resolveModel(model, 'unexpected'), model);
      assert.equal(await llm.completeText({model, apiKeys, user:'test'}), 'ok');
    }
    const router = require('./dist/lib/llm/openrouter');
    assert.equal((await router.getOpenRouterCredits('sample'))?.balance, 3);
    assert.deepEqual(calls, [
      ['POST','/anthropic/v1/messages','claude-ci'],
      ['POST','/openai/v1/responses','gpt-ci'],
      ['POST','/google/v1beta/models/gemini-ci:generateContent',undefined],
      ['POST','/router/api/v1/chat/completions','vendor/ci'],
      ['GET','/router/api/v1/credits',undefined],
    ]);
    console.log('LLM requests verified on loopback with synthetic keys');
  } finally {
    server.closeAllConnections();
    server.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
