import http from "node:http";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

let server: http.Server;
let origin: string;
let calls: Array<{ url: string; headers: http.IncomingHttpHeaders; body: any }>;
let replies: Array<{ events: unknown[] }>;
let llm: typeof import("./index");
const routes = [
    ["auto/subscription", "/or/v1/chat/completions", "openrouter"],
    ["auto/gpt", "/gpt/v1/responses", "openai"],
    ["auto/claude-sonnet", "/claude/v1/messages", "claude"],
    ["auto/gemini", "/gemini/v1/responses", "gemini"],
    ["auto/best-free", "/or/v1/chat/completions", "openrouter"],
] as const;
const envKeys = { openai: "OPENAI_API_KEY", claude: "ANTHROPIC_API_KEY", gemini: "GEMINI_API_KEY", openrouter: "OPENROUTER_API_KEY" };

beforeEach(async () => {
    calls = []; replies = [];
    server = http.createServer(async (req, res) => {
        let raw = ""; for await (const chunk of req) raw += chunk;
        calls.push({ url: req.url!, headers: req.headers, body: JSON.parse(raw) });
        const reply = replies.shift();
        if (reply) {
            res.setHeader("content-type", "text/event-stream");
            res.end(reply.events.map(event => `${req.url!.endsWith("/messages") ? "event: " + (event as any).type + "\n" : ""}data: ${JSON.stringify(event)}\n\n`).join("")); return;
        }
        res.setHeader("content-type", "application/json");
        res.end(JSON.stringify(req.url!.endsWith("/responses") ? { output_text: "accepted" } : req.url!.endsWith("/messages")
            ? { id: "msg_test", type: "message", role: "assistant", model: "verified-test-model", content: [{ type: "text", text: "accepted" }], stop_reason: "end_turn", usage: { input_tokens: 1, output_tokens: 1 } }
            : { choices: [{ message: { content: "accepted" } }] }));
    });
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    origin = `http://127.0.0.1:${(server.address() as any).port}`;
    for (const [family, name] of Object.entries(envKeys)) vi.stubEnv(name, `synthetic-${family}`);
    vi.stubEnv("OPENAI_BASE_URL", `${origin}/gpt/v1///`);
    vi.stubEnv("ANTHROPIC_BASE_URL", `${origin}/claude`);
    vi.stubEnv("GOOGLE_GEMINI_BASE_URL", `${origin}/gemini/v1beta///`);
    vi.stubEnv("GEMINI_BASE_URL", "");
    vi.stubEnv("OPENROUTER_BASE_URL", `${origin}/or/v1/`);
    vi.resetModules(); llm = await import("./index");
});
afterEach(async () => { server.closeAllConnections(); await new Promise<void>(resolve => server.close(() => resolve())); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

it.each(routes)("sends %s through its own family key and endpoint", async (model, url, family) => {
    expect(await llm.completeText({ model, user: "synthetic ping" })).toBe("accepted");
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(url);
    expect(calls[0].body.model).toBe(model);
    expect(calls[0].headers[family === "claude" ? "x-api-key" : "authorization"]).toBe(family === "claude" ? "synthetic-claude" : `Bearer synthetic-${family}`);
    expect(calls[0].body).not.toHaveProperty("reasoning_effort");
    expect(calls[0].body.reasoning?.effort).toBeUndefined();
});

it.each([
    ["patron-gpt", "auto/gpt"], ["patron-gpt-deep", "auto/gpt"], ["gpt-6.2-astra-xhigh", "auto/gpt"],
    ["patron-gemini", "auto/gemini"], ["gemini-4-neon", "auto/gemini"], ["patron-claude", "auto/claude-sonnet"],
    ["auto/thrifty", "auto/subscription"], ["openrouter/auto/subscription", "auto/subscription"],
    ["patron-helper", "auto/best-free"], ["openrouter/auto/best-free", "auto/best-free"], ["openrouter/patron-free-llm", "auto/best-free"],
])("migrates %s on the actual wire with the correct credential family", async (legacy, canonical) => {
    const [, url, family] = routes.find(row => row[0] === canonical)!;
    expect(await llm.completeText({ model: legacy, user: "synthetic ping" })).toBe("accepted");
    expect(calls[0].body.model).toBe(canonical); expect(calls[0].url).toBe(url);
    expect(calls[0].headers[family === "claude" ? "x-api-key" : "authorization"]).toBe(family === "claude" ? "synthetic-claude" : `Bearer synthetic-${family}`);
    expect(calls[0].body.reasoning?.effort).toBeUndefined();
});

it("Gemini uses only its own explicit override, never an available GPT override", async () => {
    await llm.completeText({ model: "auto/gemini", user: "ping", apiKeys: { gemini: "synthetic-user-gemini", openai: "wrong-gpt" } });
    expect(calls[0].headers.authorization).toBe("Bearer synthetic-user-gemini");
    vi.stubEnv("GEMINI_API_KEY", "");
    await expect(llm.completeText({ model: "auto/gemini", user: "ping", apiKeys: { openai: "wrong-gpt" } })).rejects.toThrow(/GEMINI_API_KEY/);
    expect(calls).toHaveLength(1);
});

it("a missing Gemini Responses gateway fails before network despite an OpenAI gateway", async () => {
    vi.stubEnv("GOOGLE_GEMINI_BASE_URL", ""); vi.stubEnv("GEMINI_BASE_URL", "");
    await expect(llm.completeText({ model: "auto/gemini", user: "ping" })).rejects.toThrow(/Gemini.*gateway/i);
    expect(calls).toHaveLength(0);
});

it.each(["", "/tenant", "/tenant/v1", "/tenant/v1beta/", "/tenant/v1beta///"])("normalizes Gemini base %s without replacing deployment prefixes", async prefix => {
    vi.stubEnv("GOOGLE_GEMINI_BASE_URL", origin + prefix);
    await llm.completeText({ model: "auto/gemini", user: "ping" });
    const base = prefix.replace(/\/+$/, "").replace(/\/v1beta$/, "/v1");
    expect(calls[0].url).toBe((base.endsWith("/v1") ? base : base + "/v1") + "/responses");
});

it("keeps full Gemini output items and call IDs through two consecutive tool rounds", async () => {
    const reasoning = { type: "reasoning", id: "reason_1", encrypted_content: "synthetic-opaque", summary: [] };
    const c1 = { type: "function_call", id: "fc_1", call_id: "call_1", name: "read_document", arguments: '{"docIndex":1}', status: "completed" };
    const c2 = { type: "function_call", id: "fc_2", call_id: "call_2", name: "read_document", arguments: '{"docIndex":2}', status: "completed" };
    replies.push(...[c1, c2].map((call, index) => ({ events: [
        ...(index === 0 ? [{ type: "response.output_item.done", item: reasoning }] : []),
        { type: "response.output_item.done", item: call },
        { type: "response.completed", response: { id: `response_${index}`, usage: { input_tokens: 10, output_tokens: 2, cost: 0.01 } } },
    ] })), { events: [{ type: "response.output_text.delta", delta: "two documents verified" }, { type: "response.completed", response: { id: "final", usage: { input_tokens: 10, output_tokens: 2, cost: 0.01 } } }] });
    const executed: string[] = [];
    const messages = [{ role: "user" as const, content: "Read both supplied documents" }];
    const result = await llm.streamChatWithTools({ model: "auto/gemini", systemPrompt: "Only supplied documents", messages,
        tools: [{ type: "function", function: { name: "read_document", description: "Read one document", parameters: { type: "object" } } }],
        runTools: async tools => { executed.push(...tools.map(t => t.id)); return tools.map(t => ({ tool_use_id: t.id, content: "nonce-" + t.input.docIndex })); },
    });
    expect(executed).toEqual(["call_1", "call_2"]); expect(calls).toHaveLength(3);
    expect(calls[2].body.input).toEqual([...messages, reasoning, c1, { type: "function_call_output", call_id: "call_1", output: "nonce-1" }, c2, { type: "function_call_output", call_id: "call_2", output: "nonce-2" }]);
    for (const call of calls) { expect(call.url).toBe("/gemini/v1/responses"); expect(call.headers.authorization).toBe("Bearer synthetic-gemini"); expect(call.body).not.toHaveProperty("previous_response_id"); expect(call.body.instructions).toBe("Only supplied documents"); }
    expect(result.fullText).toBe("two documents verified"); expect(result.usage).toEqual({ promptTokens: 30, completionTokens: 6, costUsd: 0.03 });
});

it.each([undefined, "low", "high"])("passes only explicitly requested Responses effort %s", async effort => {
    replies.push({ events: [{ type: "response.output_text.delta", delta: "ok" }, { type: "response.completed", response: { usage: { input_tokens: 1, output_tokens: 1 } } }] });
    await llm.streamChatWithTools({ model: "auto/gpt", systemPrompt: "test", messages: [{ role: "user", content: "ping" }], enableThinking: true, ...(effort ? { reasoningEffort: effort as "low" | "high" } : {}) });
    expect(calls[0].body.reasoning?.summary).toBe("auto"); expect(calls[0].body.reasoning?.effort).toBe(effort);
});

it("does not assign a static model price to dynamic or retired logical routes", async () => {
    const { resolveCost } = await import("./pricing");
    for (const model of [...routes.map(row => row[0]), "patron-gpt", "patron-gpt-deep", "patron-gemini", "patron-claude", "patron-helper"]) {
        expect(resolveCost(model, 1000, 1000, null)).toEqual({ costUsd: null, estimated: true, unpriced: true });
        expect(resolveCost(model, 1000, 1000, 0.123)).toEqual({ costUsd: 0.123, estimated: false, unpriced: false });
    }
});

it.each([undefined, "low"])("does not force Claude effort and preserves explicit %s", async effort => {
    replies.push({ events: [
        { type: "message_start", message: { id: "msg_1", type: "message", role: "assistant", model: "verified-test-model", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 0 } } },
        { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
        { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "ok" } },
        { type: "content_block_stop", index: 0 },
        { type: "message_delta", delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 1 } },
        { type: "message_stop" },
    ] });
    await llm.streamChatWithTools({ model: "auto/claude-sonnet", systemPrompt: "test", messages: [{ role: "user", content: "ping" }], enableThinking: true, ...(effort ? { reasoningEffort: effort as "low" } : {}) });
    expect(calls[0].body.output_config?.effort).toBe(effort);
});

it.each([undefined, "low"])("preserves only explicit Chat Completions effort %s", async effort => {
    replies.push({ events: [{ choices: [{ delta: { content: "ok" }, finish_reason: "stop" }], usage: { prompt_tokens: 1, completion_tokens: 1, cost: 0 } }] });
    await llm.streamChatWithTools({ model: "auto/subscription", systemPrompt: "test", messages: [{ role: "user", content: "ping" }], enableThinking: true, ...(effort ? { reasoningEffort: effort as "low" } : {}) });
    expect(calls[0].body.reasoning_effort).toBe(effort);
});
