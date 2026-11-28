import fs from "node:fs";
import path from "node:path";

const root = process.argv[2];
if (!root) throw new Error("Usage: node configure-provider-urls.mjs UPSTREAM_DIR");

function replaceOnce(relative, before, after) {
  const file = path.join(root, relative);
  const original = fs.readFileSync(file, "utf8");
  if (original.includes(after)) return;
  if (original.split(before).length !== 2) {
    throw new Error("Provider implementation changed upstream: " + relative + "; inspect whether native base URL support is available");
  }
  fs.writeFileSync(file, original.replace(before, () => after));
}

// Runtime endpoint and aliases apply only to the server's configured key.
// A user-supplied key keeps the original provider endpoint and model ID.
replaceOnce(
  "backend/src/lib/llm/openai.ts",
  'const OPENAI_RESPONSES_URL = "https://api.openai.com/v1/responses";',
  `const OPENAI_RESPONSES_URL = "https://api.openai.com/v1/responses";
const OPENAI_CONFIGURED_URL = (process.env.OPENAI_BASE_URL?.trim() || "https://api.openai.com/v1").replace(/\\/+$/, "") + "/responses";
const OPENAI_MODEL_MAP: Record<string, string> = (() => {
    const value: unknown = JSON.parse(process.env.OPENAI_MODEL_MAP_JSON || "{}");
    if (!value || typeof value !== "object" || Array.isArray(value) ||
        Object.values(value).some((alias) => typeof alias !== "string" || !alias.trim())) {
        throw new Error("OPENAI_MODEL_MAP_JSON must be an object of nonempty model aliases");
    }
    return value as Record<string, string>;
})();
function useConfiguredOpenAI(key: string): boolean {
    return !!process.env.OPENAI_BASE_URL?.trim() && key === process.env.OPENAI_API_KEY?.trim();
}`
);
replaceOnce(
  "backend/src/lib/llm/openai.ts",
  'const response = await fetch(OPENAI_RESPONSES_URL, {',
  'const response = await fetch(useConfiguredOpenAI(params.apiKey) ? OPENAI_CONFIGURED_URL : OPENAI_RESPONSES_URL, {'
);
replaceOnce(
  "backend/src/lib/llm/openai.ts",
  'body: JSON.stringify({\n            model: params.model,',
  'body: JSON.stringify({\n            model: useConfiguredOpenAI(params.apiKey) ? (OPENAI_MODEL_MAP[params.model] || params.model) : params.model,'
);

// The Anthropic SDK adds /v1/messages itself. Preserve direct BYOK requests.
replaceOnce(
  "backend/src/lib/llm/claude.ts",
  'return new Anthropic({ apiKey: apiKeyValue });',
  'return new Anthropic({ apiKey: apiKeyValue, baseURL: apiKeyValue === process.env.ANTHROPIC_API_KEY?.trim() ? (process.env.ANTHROPIC_BASE_URL?.trim() || undefined) : undefined });'
);
