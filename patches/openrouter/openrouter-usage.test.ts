import { afterEach, expect, it, vi } from "vitest";

afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
});

it("requests usage only on OpenRouter's own endpoint, for streaming and helper calls", async () => {
    for (const host of ["openrouter.ai", "openrouter.ai.gateway.invalid"]) {
        const base = `https://${host}/api/v1`;
        vi.stubEnv("OPENROUTER_BASE_URL", base);
        vi.resetModules();
        const { completeOpenRouterText, streamOpenRouter } = await import("./openrouter");
        const fetchMock = vi.fn<typeof fetch>()
            .mockResolvedValueOnce(Response.json({ choices: [{ message: { content: "Title" } }] }))
            .mockResolvedValueOnce(new Response('data: {"choices":[{"delta":{"content":"Answer"},"finish_reason":"stop"}]}\n\n'));
        vi.stubGlobal("fetch", fetchMock);
        const params = { model: "openrouter/test", apiKeys: { openrouter: "synthetic-test-key" } };
        expect(await completeOpenRouterText({ ...params, user: "Name this" })).toBe("Title");
        expect((await streamOpenRouter({ ...params, systemPrompt: "Answer briefly", messages: [{ role: "user", content: "Hello" }] })).fullText).toBe("Answer");
        expect(fetchMock).toHaveBeenCalledTimes(2);
        for (const [url, init] of fetchMock.mock.calls) {
            expect(url).toBe(base + "/chat/completions");
            const body = JSON.parse(String(init?.body));
            if (host === "openrouter.ai") expect(body.usage).toEqual({ include: true });
            else expect.soft(body).not.toHaveProperty("usage");
        }
    }
});
