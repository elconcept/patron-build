import { expect, it } from "vitest";
import * as catalog from "./models";
import { egressForModel } from "../routing/egress";
import { providerLabelForModel } from "../routing/auditLlmRoute";

it("exposes exactly six cloud routes, with a separate helper and a local-only Ollama path", () => {
    const providers = {
        "patron-gpt": "openai", "patron-gpt-deep": "openai", "auto/thrifty": "openai",
        "patron-gemini": "gemini", "patron-claude": "claude", "patron-helper": "openai",
    };
    const tiers = [catalog.CLAUDE_MAIN_MODELS, catalog.GEMINI_MAIN_MODELS, catalog.OPENAI_MAIN_MODELS,
        catalog.CLAUDE_MID_MODELS, catalog.GEMINI_MID_MODELS, catalog.OPENAI_MID_MODELS,
        catalog.CLAUDE_LOW_MODELS, catalog.GEMINI_LOW_MODELS, catalog.OPENAI_LOW_MODELS];
    expect(new Set(tiers.flat())).toEqual(new Set(Object.keys(providers)));
    expect(catalog.DEFAULT_MAIN_MODEL).toBe("patron-gpt");
    expect([catalog.DEFAULT_TITLE_MODEL, catalog.DEFAULT_TABULAR_MODEL]).toEqual(["patron-helper", "patron-helper"]);
    for (const [id, provider] of Object.entries(providers)) {
        expect(catalog.resolveModel(id, "BAD")).toBe(id);
        expect(catalog.providerForModel(id)).toBe(provider);
        expect(egressForModel(id)).toBe("us-with-dpa");
        const label = provider === "gemini" ? "google" : provider === "claude" ? "anthropic" : provider;
        expect(providerLabelForModel(id)).toBe(label);
    }
    expect(catalog.resolveModel("ollama/local:latest", "BAD")).toBe("ollama/local:latest");
    expect(egressForModel("ollama/local:latest")).toBe("no-egress");
    expect(providerLabelForModel("ollama/local:latest")).toBe("ollama");
    expect(providerLabelForModel("auto/unknown")).toBe("unknown");
});
