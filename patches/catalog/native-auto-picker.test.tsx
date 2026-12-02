import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ModelToggle, DEFAULT_MODEL_ID, dozwolonyModel } from "./ModelToggle";

const labels = ["Automatyczny (abonamenty)", "GPT", "Claude", "Gemini", "OpenLLM"];
it("renders exactly five honest choices with subscription Auto first and selected by default", async () => {
    const onChange = vi.fn();
    render(<ModelToggle value={DEFAULT_MODEL_ID} onChange={onChange} apiKeys={{ openai: { configured: true }, claude: { configured: true }, gemini: { configured: true }, openrouter: { configured: true } } as any} />);
    const trigger = screen.getByRole("button");
    expect(trigger.textContent).toBe(labels[0]);
    fireEvent.keyDown(trigger, { key: "ArrowDown" });
    const items = await screen.findAllByRole("menuitem");
    expect(items.map(item => item.textContent)).toEqual(labels);
    fireEvent.click(items[3]); expect(onChange).toHaveBeenCalledWith("auto/gemini");
    expect(DEFAULT_MODEL_ID).toBe("auto/subscription");
});

it("requires a Gemini key for Gemini and preserves an explicitly saved local choice", async () => {
    render(<ModelToggle value="ollama/local:latest" onChange={() => {}} apiKeys={{ openai: { configured: true } } as any} />);
    const trigger = screen.getByRole("button");
    expect(trigger.textContent).toBe("ollama/local:latest");
    fireEvent.keyDown(trigger, { key: "ArrowDown" });
    const items = await screen.findAllByRole("menuitem");
    const gemini = items.find(item => item.textContent === "Gemini")!;
    expect(gemini, "the logical Gemini choice must be visible").toBeDefined();
    expect(within(gemini).getByLabelText("API key missing")).toBeTruthy();
    expect(dozwolonyModel("patron-gemini")).toBe("auto/gemini");
    expect(dozwolonyModel("gpt-6.2-astra-xhigh")).toBe("auto/gpt");
    expect(dozwolonyModel("ollama/local:latest")).toBe("ollama/local:latest");
});
