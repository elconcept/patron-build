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
  if (streamReplies.length) {
    const reply = streamReplies.shift();
    res.statusCode = reply.status ?? 200;
    if (reply.rawSse !== undefined) {
      res.setHeader("Content-Type", "text/event-stream");
      return res.end(reply.rawSse);
    }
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
  OPENAI_MODEL_MAP_JSON: '{"auto/gpt":"wrong-old-alias"}',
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
          messages = { create: async params => { sdkOptions.anthropicModel = params.model; return { content: [{ type: "text", text: "ok" }] }; } };
        });
      }, { context });
    }
    if (specifier === "@google/genai") {
      return new vm.SyntheticModule(["GoogleGenAI"], function () {
        this.setExport("GoogleGenAI", class {
          constructor(options) { sdkOptions.google = options; }
          models = { generateContent: async params => { sdkOptions.googleModel = params.model; return { text: "ok" }; } };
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
    assert.equal(await openai.namespace.completeOpenAIText({ model: "auto/gpt", user: "ping", apiKeys }), "ok");
  }
  assert.equal(calls[0].url, "/v1/responses");
  assert.equal(calls[0].body.model, "auto/gpt");
  assert.equal(calls[1].url, "/v1/responses");
  assert.equal(calls[1].headers.authorization, "Bearer test-user-override");
  assert.equal(calls[1].body.model, "auto/gpt");
  const router = await load(path.join(llm, "openrouter.ts"));
  await router.evaluate();
  assert.equal(await router.namespace.completeOpenRouterText({ model: "openrouter/google/gemini-4-carbon", user: "ping" }), "ok");
  assert.equal(calls[2].url, "/v1/chat/completions");
  assert.equal(calls[2].body.model, "google/gemini-4-carbon");
  assert.ok(!Object.hasOwn(calls[2].body, "usage"), "gateway must not receive the OpenRouter usage extension");
  await router.namespace.getOpenRouterCredits();
  assert.equal(calls[3].url, "/v1/credits");
  const claude = await load(path.join(llm, "claude.ts"));
  await claude.evaluate();
  await claude.namespace.completeClaudeText({ model: "auto/claude-sonnet", user: "ping" });
  assert.equal(sdkOptions.anthropic.baseURL, origin);
  assert.equal(sdkOptions.anthropicModel, "auto/claude-sonnet");
  const gemini = await load(path.join(llm, "gemini.ts"));
  await gemini.evaluate();
  await gemini.namespace.completeGeminiText({ model: "gemini-4-hydrogen", user: "ping" });
  assert.equal(sdkOptions.google.httpOptions.baseUrl, origin);
  assert.equal(sdkOptions.googleModel, "gemini-4-hydrogen");
  const models = await load(path.join(llm, "models.ts"));
  await models.evaluate();
  assert.equal(models.namespace.providerForModel("auto/gemini"), "gemini");
  for (const id of ["auto/gpt", "auto/gemini"]) {
    assert.equal(await openai.namespace.completeOpenAIText({ model: id, user: "ping" }), "ok");
    assert.equal(calls.at(-1).url, "/v1/responses");
    assert.equal(calls.at(-1).body.model, id);
  }
  const toolItem = { type: "function_call", call_id: "c1", name: "lookup", arguments: "{}" };
  streamReplies.push(
    { events: [
      { type: "response.created", response: { id: "r1" } },
      { type: "response.output_item.done", item: toolItem },
      { type: "response.completed", response: { id: "r1", usage: { input_tokens: 10, output_tokens: 3 } } },
    ] },
    { events: [
      { type: "response.output_text.delta", delta: "found" },
      { type: "response.completed", response: { id: "r2", usage: { input_tokens: 20, output_tokens: 2 } } },
    ] },
  );
  let toolsRun = 0;
  const firstStream = calls.length;
  const streamed = await openai.namespace.streamOpenAI({
    model: "auto/gemini", systemPrompt: "Records only.",
    messages: [{ role: "user", content: "Find record" }],
    tools: [{ type: "function", function: { name: "lookup", description: "lookup", parameters: {} } }],
    runTools: async () => { toolsRun++; return [{ tool_use_id: "c1", content: "Record 7" }]; },
  });
  assert.equal(streamed.fullText, "found");
  assert.equal(toolsRun, 1);
  assert.equal(streamed.usage.promptTokens, 30);
  assert.equal(streamed.usage.completionTokens, 5);
  assert.equal(calls.length - firstStream, 2, "stateless gateway continuation takes exactly two requests");
  for (const { url, headers, body } of calls.slice(firstStream)) {
    assert.equal(url, "/v1/responses");
    assert.equal(headers.authorization, "Bearer test-gemini");
    assert.equal(body.model, "auto/gemini");
  }
  const replay = calls.at(-1).body;
  assert.equal(replay.previous_response_id, undefined);
  assert.equal(replay.instructions, "Records only.");
  assert.deepEqual(replay.input, [
    { role: "user", content: "Find record" }, toolItem,
    { type: "function_call_output", call_id: "c1", output: "Record 7" },
  ]);

  // Real adapter + HTTP streams: an already-configured source must still reject
  // failed/truncated turns before executing a queued client tool.
  const terminalProbe = {
    model: "auto/gpt", systemPrompt: "Synthetic records only.",
    messages: [{ role: "user", content: "Read the synthetic record" }],
    tools: [{ type: "function", function: { name: "lookup", description: "lookup", parameters: {} } }],
  };
  const queuedTool = { type: "response.output_item.done", item: toolItem };
  for (const [label, events] of [
    ["failed", [queuedTool, { type: "response.failed", response: { id: "failure", status: "failed", error: { code: "server_error", message: "synthetic failure" } } }]],
    ["cancelled", [queuedTool, { type: "response.completed", response: { id: "cancelled", status: "cancelled", error: null } }]],
    ["EOF after tool", [queuedTool]],
    ["keepalive EOF", [{ type: "response.in_progress", response: { id: "keepalive", status: "in_progress" } }]],
  ]) {
    const requestCount = calls.length;
    let executed = 0;
    streamReplies.push({ events });
    await assert.rejects(openai.namespace.streamOpenAI({ ...terminalProbe,
      runTools: async () => { executed++; return [{ tool_use_id: "c1", content: "Record 7" }]; },
    }), /OpenAI Responses stream (failed before completion|ended before a terminal event)/, label);
    assert.equal(executed, 0, `${label}: failed turn executed a client tool`);
    assert.equal(calls.length - requestCount, 1, `${label}: failed turn was retried`);
  }
  const incompleteRequestCount = calls.length;
  let incompleteToolsRun = 0;
  streamReplies.push({ events: [queuedTool, {
    type: "response.incomplete", response: { id: "incomplete", status: "incomplete", error: null,
      incomplete_details: { reason: "max_output_tokens" } },
  }] });
  const incomplete = await openai.namespace.streamOpenAI({ ...terminalProbe,
    runTools: async () => { incompleteToolsRun++; return [{ tool_use_id: "c1", content: "Record 7" }]; },
  });
  assert.equal(incomplete.stopReason, "max_tokens");
  assert.equal(incompleteToolsRun, 0, "incomplete response executed a client tool");
  assert.equal(calls.length - incompleteRequestCount, 1);

  const completedRequestCount = calls.length;
  let lateToolsRun = 0;
  streamReplies.push({ events: [
    { type: "response.output_text.delta", delta: "Finished." },
    { type: "response.completed", response: { id: "finished", status: "completed", error: null } },
    queuedTool,
    { type: "error", message: "unrelated trailing error" },
  ] });
  const completed = await openai.namespace.streamOpenAI({ ...terminalProbe,
    runTools: async () => { lateToolsRun++; return [{ tool_use_id: "c1", content: "Record 7" }]; },
  });
  assert.equal(completed.fullText, "Finished.");
  assert.equal(completed.stopReason, "complete");
  assert.equal(lateToolsRun, 0, "a frame after the terminal executed a client tool");
  assert.equal(calls.length - completedRequestCount, 1);

  const pricing = await load(path.join(llm, "pricing.ts"));
  await pricing.evaluate();
  for (const model of ["auto/gpt", "auto/claude-sonnet", "auto/gemini", "auto/subscription", "auto/best-free", "patron-gpt", "patron-helper"]) {
    const cost = pricing.namespace.resolveCost(model, 1000, 1000, null);
    assert.equal(cost.unpriced, true, `dynamic model must not have a fixed estimate: ${model}`);
    assert.equal(cost.costUsd, null);
  }
  console.log("Provider routing verified: real HTTP Responses/chat/credits, trailing slashes, user-key routing, unchanged model IDs, native SDK origins.");
  assert.equal(pricing.namespace.resolveCost("auto/thrifty", 1000, 1000, null).unpriced, true);
  console.log("Stateless tool continuation, token accounting and honest unknown dynamic costs verified.");
  // Verify failure semantics too: a successful catalog probe cannot stand in
  // for the stream patch when an already-configured source is being checked.
  for (const events of [
    [
      { choices: [{ index: 0, delta: { tool_calls: [{ index: 0, id: "cc-proof", type: "function", function: { name: "lookup", arguments: "{}" } }] }, finish_reason: "tool_calls" }] },
      { error: { code: 503, message: "synthetic-private-upstream-detail" } },
    ],
    [{ choices: [{ index: 0, delta: { content: "partial" }, finish_reason: null }] }],
    [{ choices: [{ index: 0, delta: {}, finish_reason: "error" }] }],
  ]) {
    streamReplies.push({ events });
    let ccToolsRun = 0;
    await assert.rejects(router.namespace.streamOpenRouter({
      model: "openrouter/synthetic-model", systemPrompt: "Synthetic transport test",
      messages: [{ role: "user", content: "Read synthetic record" }], maxIterations: 1,
      runTools: async () => { ccToolsRun++; return [{ tool_use_id: "cc-proof", content: "synthetic-result" }]; },
    }), /OpenRouter stream (failed|ended before completion)/);
    assert.equal(ccToolsRun, 0, "failed Chat Completions stream must not execute queued tools");
  }
  streamReplies.push({ rawSse: [
    'data: {"choices":[{"index":0,"delta":{"content":"complete"},"finish_reason":"stop"}]}',
    'data: {"choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"late","function":{"name":"lookup","arguments":"{}"}}]},"finish_reason":"tool_calls"}]}',
    'data: {"choices":[],"usage":{"prompt_tokens":8,"completion_tokens":2,"cost":0.0001}}',
    'data: [DONE]',
    'data: {"error":{"message":"after-terminal"}}',
    '',
  ].join("\r\n\r\n") });
  let lateCcToolsRun = 0;
  const completedCc = await router.namespace.streamOpenRouter({
    model: "openrouter/synthetic-model", messages: [{ role: "user", content: "Synthetic completion" }], maxIterations: 1,
    runTools: async () => { lateCcToolsRun++; return []; },
  });
  assert.equal(completedCc.fullText, "complete");
  assert.equal(completedCc.stopReason, "complete");
  assert.equal(completedCc.usage.costUsd, 0.0001);
  assert.equal(lateCcToolsRun, 0, "choice frames after finish must not create tool calls");
  console.log("Chat Completions failures and truncated streams reject before tools run.");
} finally {
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
}
