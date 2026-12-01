import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.resetModules(); });

describe("native Auto channel adapter boundary", () => {
    it("uses the exact slash channel and the matching family key through each native protocol", async () => {
        for (const [name, value] of Object.entries({
            OPENAI_BASE_URL: "https://gpt.invalid/v1", OPENAI_API_KEY: "operator-gpt",
            ANTHROPIC_BASE_URL: "https://claude.invalid", ANTHROPIC_API_KEY: "operator-claude",
            GOOGLE_GEMINI_BASE_URL: "https://gemini.invalid", GEMINI_API_KEY: "operator-gemini",
            OPENROUTER_BASE_URL: "https://router.invalid/v1", OPENROUTER_API_KEY: "operator-router",
        })) vi.stubEnv(name, value);
        const calls: { url: URL; headers: Headers; body: Record<string, unknown> }[] = [];
        vi.stubGlobal("fetch", async (input: string | URL | Request, init?: RequestInit) => {
            const request = new Request(input, init);
            const url = new URL(request.url), body = await request.json() as Record<string, unknown>;
            calls.push({ url, headers: request.headers, body });
            const payload = url.hostname === "gpt.invalid"
                ? { output: [{ type: "message", content: [{ type: "output_text", text: "CATALOG_OK" }] }] }
                : url.hostname === "claude.invalid"
                    ? { id: "msg_test", type: "message", role: "assistant", model: body.model, content: [{ type: "text", text: "CATALOG_OK" }], stop_reason: "end_turn", usage: { input_tokens: 1, output_tokens: 1 } }
                    : url.hostname === "gemini.invalid"
                        ? { candidates: [{ content: { role: "model", parts: [{ text: "CATALOG_OK" }] }, finishReason: "STOP" }] }
                        : { choices: [{ message: { content: "CATALOG_OK" } }] };
            return new Response(JSON.stringify(payload), { status: 200, headers: { "content-type": "application/json" } });
        });
        const { completeText } = await import("./index");
        for (const [id, path, keyHeader, key, wire] of [
            ["openrouter/auto/subscription", "/v1/chat/completions", "authorization", "Bearer user-router", "auto/subscription"],
            ["auto/gpt", "/v1/responses", "authorization", "Bearer user-gpt", "auto/gpt"],
            ["auto/claude-sonnet", "/v1/messages", "x-api-key", "user-claude", "auto/claude-sonnet"],
            ["auto/gemini", "/v1beta/models/auto/gemini:generateContent", "x-goog-api-key", "user-gemini", null],
            ["openrouter/auto/best-free", "/v1/chat/completions", "authorization", "Bearer user-router", "auto/best-free"],
        ] as const) {
            expect(await completeText({ model: id, user: "synthetic", apiKeys: { openai: "user-gpt", claude: "user-claude", gemini: "user-gemini", openrouter: "user-router" } })).toBe("CATALOG_OK");
            const call = calls.at(-1)!;
            expect(decodeURIComponent(call.url.pathname)).toBe(path);
            expect(call.headers.get(keyHeader)).toBe(key);
            if (wire !== null) expect(call.body.model).toBe(wire);
            expect(call.body.reasoning_effort).toBeUndefined();
            expect(call.body.reasoning).toBeUndefined();
        }
        expect(calls).toHaveLength(5);
    });
});
