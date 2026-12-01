import { describe, expect, it } from "vitest";
import { providerLabelForModel } from "../routing/auditLlmRoute";
import { egressForModel } from "../routing/egress";

describe("native Auto routing metadata", () => {
    it.each([
        ["openrouter/auto/subscription", "openrouter"],
        ["auto/gpt", "openai"],
        ["auto/claude-sonnet", "anthropic"],
        ["auto/gemini", "google"],
        ["openrouter/auto/best-free", "openrouter"],
    ])("attributes %s without weakening cloud egress", (model, provider) => {
        expect(providerLabelForModel(model)).toBe(provider);
        expect(egressForModel(model)).toBe("us-with-dpa");
    });
    it("keeps unknown channels unknown and cloud-classified", () => {
        expect(providerLabelForModel("auto/not-configured")).toBe("unknown");
        expect(egressForModel("auto/not-configured")).toBe("us-with-dpa");
    });
});
