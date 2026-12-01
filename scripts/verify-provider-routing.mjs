import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import vm from "node:vm";
import { stripTypeScriptTypes } from "node:module";

const root = path.resolve(process.argv[2] || "");
if (!process.argv[2]) throw new Error("Usage: node --experimental-vm-modules verify-provider-routing.mjs UPSTREAM_DIR");
const calls = [];
const sdkOptions = {};
const streamReplies = [];
const server = http.createServer(async (req, res) => {
  let raw = "";
  for await (const chunk of req) raw += chunk;
  calls.push({ url: req.url, headers: req.headers, body: raw ? JSON.parse(raw) : null });
  if (req.url.endsWith("/chat/completions") && calls.at(-1).body.usage) {
    res.statusCode = 400;
    return res.end(JSON.stringify({ error: "Unsupported Chat Completions parameter: usage" }));
  }
  if (streamReplies.length) {
    const reply = streamReplies.shift();
    res.statusCode = reply.status ?? 200;
    res.setHeader("Content-Type", reply.events ? "text/event-stream" : "application/json");
    return res.end(reply.events ? reply.events.map(event => `data: ${JSON.stringify(event)}\n\n`).join("") : JSON.stringify(reply.body));
  }
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(req.url.endsWith("/responses")
    ? { output_text: "ok" }
    : req.url.endsWith("/credits") ? { data: { total_credits: 5, total_usage: 1 } }
    : { choices: [{ message: { content: "ok" } }] }));
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const env = {
  OPENAI_API_KEY: "test-openai", ANTHROPIC_API_KEY: "test-anthropic",
  GEMINI_API_KEY: "test-gemini", OPENROUTER_API_KEY: "test-openrouter",
  OPENAI_BASE_URL: `${origin}/v1///`, ANTHROPIC_BASE_URL: origin,
  GOOGLE_GEMINI_BASE_URL: origin, OPENROUTER_BASE_URL: `${origin}/v1/`,
  OPENAI_MODEL_MAP_JSON: '{"gpt-6.2-astra":"wrong-old-alias"}',
};
const context = vm.createContext({
  process: { env }, console, Response, Headers, URL, AbortController, TextDecoder,
  setTimeout, clearTimeout,
  fetch: (url, init) => {
    assert.equal(new URL(url).origin, origin, "a provider request bypassed the configured gateway");
    return fetch(url, init);
  },
});
const modules = new Map();
async function load(file) {
  if (modules.has(file)) return modules.get(file);
  const code = stripTypeScriptTypes(fs.readFileSync(file, "utf8"));
  const mod = new vm.SourceTextModule(code, { context, identifier: file });
  modules.set(file, mod);
  await mod.link(async (specifier, referencing) => {
    if (specifier === "@anthropic-ai/sdk") {
      return new vm.SyntheticModule(["default"], function () {
        this.setExport("default", class {
          constructor(options) { sdkOptions.anthropic = options; }
          messages = { create: async () => ({ content: [{ type: "text", text: "ok" }] }) };
        });
      }, { context });
    }
    if (specifier === "@google/genai") {
      return new vm.SyntheticModule(["GoogleGenAI"], function () {
        this.setExport("GoogleGenAI", class {
          constructor(options) { sdkOptions.google = options; }
          models = { generateContent: async () => ({ text: "ok" }) };
        });
      }, { context });
    }
    assert.ok(specifier.startsWith("."), `unexpected import ${specifier}`);
    return load(path.resolve(path.dirname(referencing.identifier), `${specifier}.ts`));
  });
  return mod;
}
try {
  const llm = path.join(root, "backend/src/lib/llm");
  const openai = await load(path.join(llm, "openai.ts"));
  await openai.evaluate();
  for (const apiKeys of [undefined, { openai: "test-user-override" }]) {
    assert.equal(await openai.namespace.completeOpenAIText({ model: "gpt-6.2-astra", user: "ping", apiKeys }), "ok");
  }
  assert.equal(calls[0].url, "/v1/responses");
  assert.equal(calls[0].body.model, "gpt-6.2-astra");
  assert.equal(calls[1].url, "/v1/responses");
  assert.equal(calls[1].headers.authorization, "Bearer test-user-override");
  assert.equal(calls[1].body.model, "gpt-6.2-astra");
  const router = await load(path.join(llm, "openrouter.ts"));
  await router.evaluate();
  assert.equal(await router.namespace.completeOpenRouterText({ model: "openrouter/google/gemini-4-carbon", user: "ping" }), "ok");
  assert.equal(calls[2].url, "/v1/chat/completions");
  assert.equal(calls[2].body.model, "google/gemini-4-carbon");
  assert.equal(calls[2].body.usage, undefined);
  assert.equal(calls[2].body.stream_options, undefined);
  await router.namespace.getOpenRouterCredits();
  assert.equal(calls[3].url, "/v1/credits");
  const claude = await load(path.join(llm, "claude.ts"));
  await claude.evaluate();
  await claude.namespace.completeClaudeText({ model: "claude-sonnet-5-5", user: "ping" });
  assert.equal(sdkOptions.anthropic.baseURL, origin);
  const gemini = await load(path.join(llm, "gemini.ts"));
  await gemini.evaluate();
  await gemini.namespace.completeGeminiText({ model: "gemini-4-neon", user: "ping" });
  assert.equal(sdkOptions.google.httpOptions.baseUrl, origin);
  const toolItem = { type: "function_call", call_id: "c1", name: "lookup", arguments: "{}" };
  streamReplies.push(
    { events: [
      { type: "response.created", response: { id: "r1" } },
      { type: "response.output_item.done", item: toolItem },
      { type: "response.completed", response: { id: "r1", usage: { input_tokens: 10, output_tokens: 3 } } },
    ] },
    { status: 400, body: { error: { code: "previous_response_not_found" } } },
    { events: [
      { type: "response.output_text.delta", delta: "found" },
      { type: "response.completed", response: { id: "r2", usage: { input_tokens: 20, output_tokens: 2 } } },
    ] },
  );
  let toolsRun = 0;
  const streamed = await openai.namespace.streamOpenAI({
    model: "gpt-6.2-astra", systemPrompt: "Records only.",
    messages: [{ role: "user", content: "Find record" }],
    tools: [{ type: "function", function: { name: "lookup", description: "lookup", parameters: {} } }],
    runTools: async () => { toolsRun++; return [{ tool_use_id: "c1", content: "Record 7" }]; },
  });
  assert.equal(streamed.fullText, "found");
  assert.equal(toolsRun, 1);
  assert.equal(streamed.usage.promptTokens, 30);
  assert.equal(streamed.usage.completionTokens, 5);
  const replay = calls.at(-1).body;
  assert.equal(replay.previous_response_id, undefined);
  assert.equal(replay.instructions, "Records only.");
  assert.deepEqual(replay.input, [
    { role: "user", content: "Find record" }, toolItem,
    { type: "function_call_output", call_id: "c1", output: "Record 7" },
  ]);
  streamReplies.push({ events: [
    { choices: [{ delta: { content: "router-ok" }, finish_reason: "stop" }] },
    { choices: [], usage: { prompt_tokens: 9, completion_tokens: 2 } },
  ] });
  const routerResult = await router.namespace.streamOpenRouter({
    model: "openrouter/auto/best-free", systemPrompt: "Records only.",
    messages: [{ role: "user", content: "ping" }], runTools: async () => [],
  });
  assert.equal(routerResult.fullText, "router-ok");
  assert.equal(routerResult.usage.promptTokens, 9);
  assert.equal(routerResult.usage.completionTokens, 2);
  assert.deepEqual(calls.at(-1).body.stream_options, { include_usage: true });
  assert.equal(calls.at(-1).body.usage, undefined);
  const pricing = await load(path.join(llm, "pricing.ts"));
  await pricing.evaluate();
  for (const model of ["gpt-6.2-astra", "gpt-6-astra", "gpt-6-luna", "gemini-4-hydrogen", "gemini-4-neon", "gemini-4-carbon", "gemini-4-argon"]) {
    const cost = pricing.namespace.resolveCost(model, 1000, 1000, null);
    assert.equal(cost.unpriced, false, `missing current price for ${model}`);
    assert.ok(cost.costUsd > 0);
  }
  console.log("Provider routing verified: real HTTP Responses/chat/credits, trailing slashes, user-key routing, unchanged model IDs, native SDK origins.");
  console.log("Native tool continuation replay and token accounting verified over HTTP; current models have cost estimates.");
  console.log("Custom Chat Completions uses standard streaming usage without OpenRouter-only request fields.");
} finally {
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
}
