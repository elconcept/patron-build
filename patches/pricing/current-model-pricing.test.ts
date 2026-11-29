import { afterEach, describe, expect, it, vi } from "vitest";
import { PRICING, resolveCost } from "./pricing";
import { evaluateBudget, getCaseSpentUsd } from "../routing/budget";

afterEach(() => vi.useRealTimers());
describe("Current native model estimates", () => {
    it.each([
        ["gpt-6.2-astra", 8, 40], ["gpt-6-astra", 10, 50], ["gpt-6-luna", 0.1, 0.5],
        ["gemini-4-hydrogen", 1.5, 7.5], ["gemini-4-neon", 3, 15],
        ["gemini-4-carbon", 2, 10], ["gemini-4-argon", 2, 10],
    ])("prices %s from its published standard rates", (model, input, output) => {
        vi.useFakeTimers(); vi.setSystemTime(new Date("2026-11-29T12:00:00Z"));
        const result = resolveCost(String(model), 1000, 500, null);
        expect(result.unpriced).toBe(false);
        expect(result.estimated).toBe(true);
        expect(result.costUsd).toBeCloseTo(Number(input) / 1000 + Number(output) / 2000, 8);
        expect(PRICING[String(model)].source).toMatch(/developers.openai.com|aistudio.google.com/);
    });
    it.each(["gpt-6.2-astra", "gpt-6-astra", "gpt-6-luna"])("applies the whole-request long-context rate for %s only above 272K", model => {
        const price = PRICING[model];
        expect(resolveCost(model, 272000, 1000, null).costUsd).toBeCloseTo(0.272 * price.inputPerMtokUsd + 0.001 * price.outputPerMtokUsd);
        expect(resolveCost(model, 272001, 1000, null).costUsd).toBeCloseTo(0.272001 * 2 * price.inputPerMtokUsd + 0.001 * 1.5 * price.outputPerMtokUsd);
    });
    it.each(["gemini-4-carbon", "gemini-4-argon"])("uses the published December transition for %s", model => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date("2026-11-30T23:59:59Z"));
        expect(resolveCost(model, 1000, 1000, null).costUsd).toBeCloseTo(0.012);
        vi.setSystemTime(new Date("2026-12-01T00:00:00Z"));
        expect(resolveCost(model, 1000, 1000, null).costUsd).toBeCloseTo(0.024);
    });
    it("includes measured Gemini 4 usage in case spend and enforces the existing cap", async () => {
        const query = {
            select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), order: vi.fn().mockReturnThis(),
            limit: vi.fn().mockResolvedValue({ error: null, data: [{ payload: {
                model: "gemini-4-neon", case_id: "case-price", prompt_tokens: 10000, completion_tokens: 2000, cost_usd: null,
            } }] }),
        };
        const db = { from: vi.fn(() => query) } as never;
        const spentUsd = await getCaseSpentUsd(db, "case-price");
        expect(spentUsd).toBeCloseTo(0.06);
        expect(evaluateBudget({ capUsd: 0.05, spentUsd, override: false }).action).toBe("block");
    });
});
