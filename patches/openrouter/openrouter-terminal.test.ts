import { createServer, type Server, type ServerResponse } from "node:http";
import { afterEach, expect, it, vi } from "vitest";

let server: Server | undefined;
afterEach(async () => {
    vi.unstubAllEnvs();
    vi.resetModules();
    if (server) {
        server.closeAllConnections();
        await new Promise<void>((resolve, reject) => server!.close(error => error ? reject(error) : resolve()));
        server = undefined;
    }
});

const frame = (value: unknown) => `data: ${JSON.stringify(value)}\n\n`;
const text = (value: string) => frame({ choices: [{ index: 0, delta: { content: value }, finish_reason: null }] });
const finish = (value: string) => frame({ choices: [{ index: 0, delta: {}, finish_reason: value }] });
const call = frame({ choices: [{ index: 0, delta: { tool_calls: [{ index: 0, id: "call-proof", type: "function", function: { name: "read_document", arguments: '{"document_id":"synthetic"}' } }] }, finish_reason: null }] });
const upstreamFailure = frame({ error: { code: 503, message: "synthetic-private-upstream-detail" } });

async function adapter(streams: string[], keepOpen = false) {
    const requests: { url?: string; authorization?: string; body: Record<string, unknown> }[] = [];
    const responses: ServerResponse[] = [];
    server = createServer(async (req, res) => {
        let body = "";
        for await (const chunk of req) body += chunk;
        requests.push({ url: req.url, authorization: req.headers.authorization, body: JSON.parse(body) });
        res.writeHead(200, { "Content-Type": "text/event-stream" });
        res.write(streams[requests.length - 1] ?? upstreamFailure);
        responses.push(res);
        if (!keepOpen) res.end();
    });
    await new Promise<void>(resolve => server!.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Missing synthetic endpoint");
    vi.stubEnv("OPENROUTER_BASE_URL", `http://127.0.0.1:${address.port}/v1`);
    vi.stubEnv("OPENROUTER_API_KEY", "synthetic-route-key");
    vi.resetModules();
    const { streamOpenRouter } = await import("./openrouter");
    const executed: string[] = [];
    const started: string[] = [];
    const run = () => streamOpenRouter({
        model: "openrouter/synthetic-model", systemPrompt: "Synthetic transport test",
        messages: [{ role: "user", content: "Read the synthetic document" }],
        tools: [{ type: "function", function: { name: "read_document", description: "Synthetic read", parameters: { type: "object", properties: { document_id: { type: "string" } }, required: ["document_id"] } } }],
        callbacks: { onToolCallStart: tool => started.push(tool.id) },
        runTools: async calls => calls.map(tool => {
            executed.push(tool.id);
            return { tool_use_id: tool.id, content: "synthetic-result-8291" };
        }),
    });
    return { run, requests, executed, started, endStreams: () => responses.forEach(response => response.end()) };
}

it.each([
    ["error-only event", upstreamFailure],
    ["error after partial text", text("Partial answer") + upstreamFailure],
    ["error after a complete tool-call finish", call + finish("tool_calls") + upstreamFailure],
    ["explicit error event", frame({ type: "error", message: "synthetic-private-upstream-detail" })],
    ["error finish without an error envelope", call + finish("error")],
    ["error finish after a queued tool batch", call + finish("tool_calls") + finish("error")],
])("rejects %s without executing queued tools or exposing upstream details", async (_name, stream) => {
    const a = await adapter([stream]);
    await expect(a.run()).rejects.toThrow(/^OpenRouter stream failed$/);
    expect(a.executed).toEqual([]);
    expect(a.started).toEqual([]);
    expect(a.requests).toHaveLength(1);
});

it.each([
    ["partial answer", text("Unfinished answer")],
    ["queued tool call", call],
    ["empty stream", ""],
])("rejects an EOF without finish_reason after %s", async (_name, stream) => {
    const a = await adapter([stream]);
    await expect(a.run()).rejects.toThrow(/OpenRouter stream ended before completion/);
    expect(a.executed).toEqual([]);
    expect(a.started).toEqual([]);
    expect(a.requests).toHaveLength(1);
});

it("keeps valid tool-result continuation and usage after a completed stream", async () => {
    const a = await adapter([
        call + finish("tool_calls") + "data: [DONE]\n\n",
        text("synthetic-result-8291") + finish("stop") + frame({ choices: [], usage: { prompt_tokens: 23, completion_tokens: 7, cost: 0.0004 } }) + "data: [DONE]\n\n",
    ]);
    const result = await a.run();
    expect(result).toEqual({ fullText: "synthetic-result-8291", stopReason: "complete", usage: { promptTokens: 23, completionTokens: 7, costUsd: 0.0004 } });
    expect(a.executed).toEqual(["call-proof"]);
    expect(a.started).toEqual(["call-proof"]);
    expect(a.requests).toHaveLength(2);
    expect(a.requests[1].body.messages).toContainEqual({ role: "tool", tool_call_id: "call-proof", content: "synthetic-result-8291" });
    for (const request of a.requests) {
        expect(request.url).toBe("/v1/chat/completions");
        expect(request.authorization).toBe("Bearer synthetic-route-key");
    }
});

it("retains max_tokens for an explicit length limit and does not execute partial tools", async () => {
    const a = await adapter([text("Partial") + call + finish("length")]);
    expect((await a.run()).stopReason).toBe("max_tokens");
    expect(a.executed).toEqual([]);
    expect(a.started).toEqual([]);
});

it("does not replace a completed text turn with tool frames after its finish", async () => {
    const a = await adapter([
        text("Completed answer") + finish("stop") + call + finish("tool_calls"),
        text("Unexpected continuation") + finish("stop"),
    ]);
    expect((await a.run()).fullText).toBe("Completed answer");
    expect(a.executed).toEqual([]);
    expect(a.started).toEqual([]);
    expect(a.requests).toHaveLength(1);
});

it("does not add a late tool to a finished tool batch", async () => {
    const lateCall = frame({ choices: [{ index: 0, delta: { tool_calls: [{ index: 1, id: "late-call", type: "function", function: { name: "read_document", arguments: '{"document_id":"late"}' } }] }, finish_reason: null }] });
    const a = await adapter([
        call + finish("tool_calls") + lateCall,
        text("synthetic-result-8291") + finish("stop"),
    ]);
    expect((await a.run()).stopReason).toBe("complete");
    expect(a.executed).toEqual(["call-proof"]);
    expect(a.started).toEqual(["call-proof"]);
    expect(a.requests).toHaveLength(2);
});

it("accepts CRLF event boundaries", async () => {
    const a = await adapter([(text("Completed answer") + finish("stop") + "data: [DONE]\n\n").replaceAll("\n", "\r\n")]);
    expect((await a.run()).fullText).toBe("Completed answer");
});

it("ignores tool calls and errors after the DONE boundary", async () => {
    const a = await adapter([text("Completed answer") + finish("stop") + "data: [DONE]\n\n" + call + upstreamFailure]);
    expect((await a.run()).fullText).toBe("Completed answer");
    expect(a.executed).toEqual([]);
    expect(a.started).toEqual([]);
});

it("returns at DONE when the server keeps its response open", async () => {
    const a = await adapter([text("Completed answer") + finish("stop") + "data: [DONE]\n\n"], true);
    const running = a.run();
    let timer: ReturnType<typeof setTimeout>;
    try {
        const outcome = await Promise.race([
            running.then(result => result.fullText),
            new Promise<string>(resolve => { timer = setTimeout(() => resolve("Still waiting for EOF"), 1000); }),
        ]);
        expect(outcome).toBe("Completed answer");
    } finally {
        clearTimeout(timer!);
        a.endStreams();
        await running.catch(() => undefined);
    }
});
