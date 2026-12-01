import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type RequestBody = Record<string, unknown>;
let server: http.Server;
let requests: RequestBody[];

beforeEach(async () => {
  requests = [];
  server = http.createServer(async (req, res) => {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    const body = JSON.parse(raw) as RequestBody;
    requests.push(body);
    if ("usage" in body) {
      res.writeHead(400, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Unsupported Chat Completions parameter: usage" }));
      return;
    }
    if (!body.stream) {
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ choices: [{ message: { content: "title" } }] }));
      return;
    }
    res.setHeader("Content-Type", "text/event-stream");
    const events = requests.length === 1 ? [
      { choices: [{ delta: { tool_calls: [{ index: 0, id: "doc-call", function: { name: "read_document", arguments: '{"document_id":"D1"}' } }] }, finish_reason: "tool_calls" }] },
    ] : [
      { choices: [{ delta: { content: "DOCUMENT_NONCE" }, finish_reason: "stop" }] },
      { choices: [], usage: { prompt_tokens: 17, completion_tokens: 4 } },
    ];
    res.end(events.map(event => `data: ${JSON.stringify(event)}\n\n`).join("") + "data: [DONE]\n\n");
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  vi.stubEnv("OPENROUTER_BASE_URL", `${origin}/v1/`);
  vi.stubEnv("OPENROUTER_API_KEY", "synthetic-test-key");
  vi.resetModules();
});

afterEach(async () => {
  server.closeAllConnections();
  await new Promise<void>(resolve => server.close(() => resolve()));
  vi.unstubAllEnvs();
});

describe("OpenRouter adapter with a custom Chat Completions base", () => {
  it("creates a title without sending the OpenRouter-only usage parameter", async () => {
    const { completeOpenRouterText } = await import("./openrouter");
    await expect(completeOpenRouterText({ model: "openrouter/auto/best-free", user: "Title" })).resolves.toBe("title");
    expect(requests[0]).not.toHaveProperty("usage");
    expect(requests[0]).not.toHaveProperty("stream_options");
  });

  it("streams a tool call, returns its result, and captures standard usage", async () => {
    const { streamOpenRouter } = await import("./openrouter");
    const toolCalls: string[] = [];
    const result = await streamOpenRouter({
      model: "openrouter/auto/best-free",
      systemPrompt: "Use the supplied document tool.",
      messages: [{ role: "user", content: "Read D1" }],
      tools: [{ type: "function", function: { name: "read_document", description: "Read a document.", parameters: { type: "object", properties: { document_id: { type: "string" } }, required: ["document_id"] } } }],
      runTools: async calls => {
        toolCalls.push(...calls.map(call => call.name));
        expect(calls[0].input).toEqual({ document_id: "D1" });
        return [{ tool_use_id: "doc-call", content: "DOCUMENT_NONCE" }];
      },
    });
    expect(toolCalls).toEqual(["read_document"]);
    expect(result.fullText).toBe("DOCUMENT_NONCE");
    expect(result.usage).toMatchObject({ promptTokens: 17, completionTokens: 4 });
    expect(requests).toHaveLength(2);
    for (const body of requests) {
      expect(body).not.toHaveProperty("usage");
      expect(body.stream_options).toEqual({ include_usage: true });
    }
    expect(requests[1].messages).toContainEqual({ role: "tool", tool_call_id: "doc-call", content: "DOCUMENT_NONCE" });
  });

  it("keeps OpenRouter usage and cost reporting on the official origin", async () => {
    vi.stubEnv("OPENROUTER_BASE_URL", "https://openrouter.ai/api/v1/");
    const { buildChatBody } = await import("./openrouter");
    for (const stream of [false, true]) {
      const body = buildChatBody({ model: "openrouter/example/model", messages: [], stream });
      expect(body.usage).toEqual({ include: true });
      expect(body).not.toHaveProperty("stream_options");
    }
  });
});
