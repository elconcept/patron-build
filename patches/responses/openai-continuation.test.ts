import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let streamOpenAI: typeof import("./openai").streamOpenAI;
beforeEach(async () => {
    vi.stubEnv("OPENAI_BASE_URL", "https://api.openai.com/v1");
    vi.resetModules();
    ({ streamOpenAI } = await import("./openai"));
});

function sse(events: unknown[]): Response {
    return new Response(events.map(event => `data: ${JSON.stringify(event)}\n\n`).join(""), {
        headers: { "Content-Type": "text/event-stream" },
    });
}
const reasoning = { type: "reasoning", id: "r1", summary: [], encrypted_content: "opaque-test" };
const call = { type: "function_call", id: "fc1", call_id: "c1", name: "lookup", arguments: "{}", status: "completed" };
const first = () => sse([
    { type: "response.created", response: { id: "resp1" } },
    { type: "response.output_item.done", item: reasoning },
    { type: "response.output_item.done", item: call },
    { type: "response.completed", response: { id: "resp1", usage: { input_tokens: 100, output_tokens: 12 } } },
]);
const final = () => sse([
    { type: "response.created", response: { id: "resp2" } },
    { type: "response.output_text.delta", delta: "Answer" },
    { type: "response.completed", response: { id: "resp2", usage: { input_tokens: 140, output_tokens: 8 } } },
]);
const missing = () => new Response(JSON.stringify({ error: { code: "previous_response_not_found" } }), { status: 400 });
function params() {
    return {
        model: "gpt-6.2-astra", systemPrompt: "Use the supplied records.",
        messages: [{ role: "user" as const, content: "Find record" }],
        apiKeys: { openai: "synthetic-test-key" },
        tools: [{ type: "function" as const, function: { name: "lookup", description: "Find a record", parameters: {} } }],
        runTools: vi.fn(async () => [{ tool_use_id: "c1", content: "Record 7" }]),
    };
}
afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
});

describe("Responses tool continuation", () => {
    it("sends the transcript on the second gateway request without probing for stored state", async () => {
        const base = "https://api.openai.com.gateway.invalid/v1";
        vi.stubEnv("OPENAI_BASE_URL", base);
        vi.resetModules();
        const gateway = await import("./openai");
        const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(first()).mockResolvedValueOnce(final());
        vi.stubGlobal("fetch", fetchMock);
        const p = params();
        expect((await gateway.streamOpenAI(p)).fullText).toBe("Answer");
        expect(p.runTools).toHaveBeenCalledTimes(1);
        expect(fetchMock).toHaveBeenCalledTimes(2);
        const [url, init] = fetchMock.mock.calls[1];
        expect(url).toBe(base + "/responses");
        const body = JSON.parse(String(init?.body));
        expect(body).not.toHaveProperty("previous_response_id");
        expect(body.instructions).toBe(p.systemPrompt);
        expect(body.input).toEqual([
            ...p.messages, reasoning, call,
            { type: "function_call_output", call_id: "c1", output: "Record 7" },
        ]);
    });

    it("rejects a gateway error delivered after the HTTP 200 stream has started", async () => {
        const message = "Upstream stream failed before completion.";
        const response = sse([{
            type: "error", code: null, message, param: null,
            error: { type: "stream_error", code: "stream_error", message, param: null },
            sequence_number: 1,
        }]);
        const fetchMock = vi.fn().mockResolvedValueOnce(response);
        vi.stubGlobal("fetch", fetchMock);
        const p = params();
        await expect(streamOpenAI(p)).rejects.toThrow("OpenAI Responses stream failed before completion.");
        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(p.runTools).not.toHaveBeenCalled();
    });

    it("replays the complete native transcript only when prior response state is missing", async () => {
        const requests: Record<string, unknown>[] = [];
        const replies = [first(), missing(), final()];
        vi.stubGlobal("fetch", vi.fn(async (_url, init) => {
            requests.push(JSON.parse(init.body));
            return replies.shift()!;
        }));
        const p = params();
        const result = await streamOpenAI(p);
        expect(p.runTools).toHaveBeenCalledTimes(1);
        expect(requests).toHaveLength(3);
        expect(requests[1].previous_response_id).toBe("resp1");
        expect(requests[2].previous_response_id).toBeUndefined();
        expect(requests[2].instructions).toBe(p.systemPrompt);
        expect(requests[2].input).toEqual([
            ...p.messages, reasoning, call,
            { type: "function_call_output", call_id: "c1", output: "Record 7" },
        ]);
        expect(requests.every(request => request.model === p.model)).toBe(true);
        expect(result).toEqual({ fullText: "Answer", stopReason: "complete", usage: { promptTokens: 240, completionTokens: 20, costUsd: null } });
    });

    it("retains normal provider state when available and aggregates each response usage once", async () => {
        const requests: Record<string, unknown>[] = [];
        const replies = [first(), final()];
        vi.stubGlobal("fetch", vi.fn(async (_url, init) => {
            requests.push(JSON.parse(init.body));
            return replies.shift()!;
        }));
        const result = await streamOpenAI(params());
        expect(requests).toHaveLength(2);
        expect(requests[1].input).toEqual([{ type: "function_call_output", call_id: "c1", output: "Record 7" }]);
        expect(requests[1].previous_response_id).toBe("resp1");
        expect(result.usage).toEqual({ promptTokens: 240, completionTokens: 20, costUsd: null });
    });

    it("does not retry unrelated errors or execute tools again", async () => {
        const fetchMock = vi.fn().mockResolvedValueOnce(first()).mockResolvedValueOnce(
            new Response(JSON.stringify({ error: { code: "invalid_api_key" } }), { status: 401 }),
        );
        vi.stubGlobal("fetch", fetchMock);
        const p = params();
        await expect(streamOpenAI(p)).rejects.toThrow("401");
        expect(fetchMock).toHaveBeenCalledTimes(2);
        expect(p.runTools).toHaveBeenCalledTimes(1);
    });
});
