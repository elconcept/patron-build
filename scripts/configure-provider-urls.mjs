import fs from "node:fs";
import path from "node:path";

const root = process.argv[2];
if (!root) throw new Error("Usage: node configure-provider-urls.mjs UPSTREAM_DIR");
const changes = new Map();
function replaceOnce(relative, before, after) {
  const file = path.join(root, relative);
  const original = changes.get(file) ?? fs.readFileSync(file, "utf8");
  if (original.includes(after)) return;
  if (original.split(before).length !== 2) throw new Error("Provider implementation changed upstream: " + relative);
  changes.set(file, original.replace(before, () => after));
}

// Provider formats, model IDs and cloud classification stay native. The gateway
// owns all model aliases. Configured endpoints apply to every request, including
// per-user keys; server-supplied gateway keys already take precedence upstream.
replaceOnce("backend/src/lib/llm/openai.ts",
  'const OPENAI_RESPONSES_URL = "https://api.openai.com/v1/responses";',
  'const OPENAI_RESPONSES_URL = (process.env.OPENAI_BASE_URL?.trim() || "https://api.openai.com/v1").replace(/\\/+$/, "") + "/responses";');
replaceOnce("backend/src/lib/llm/openrouter.ts",
  'const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";',
  'const OPENROUTER_BASE_URL = (process.env.OPENROUTER_BASE_URL?.trim() || "https://openrouter.ai/api/v1").replace(/\\/+$/, "");\nconst OPENROUTER_URL = OPENROUTER_BASE_URL + "/chat/completions";');
replaceOnce("backend/src/lib/llm/openrouter.ts",
  'const OPENROUTER_CREDITS_URL = "https://openrouter.ai/api/v1/credits";',
  'const OPENROUTER_CREDITS_URL = OPENROUTER_BASE_URL + "/credits";');
replaceOnce("backend/src/lib/llm/claude.ts",
  'return new Anthropic({ apiKey: apiKeyValue });',
  'return new Anthropic({ apiKey: apiKeyValue, baseURL: process.env.ANTHROPIC_BASE_URL?.trim() || undefined });');
replaceOnce("backend/src/lib/llm/gemini.ts",
  'return new GoogleGenAI({ apiKey: apiKey(override) });',
  'return new GoogleGenAI({ apiKey: apiKey(override), httpOptions: { baseUrl: process.env.GOOGLE_GEMINI_BASE_URL?.trim() || process.env.GEMINI_BASE_URL?.trim() || undefined } });');
for (const [file, content] of changes) fs.writeFileSync(file, content);
console.log("Configured native provider endpoint overrides (" + changes.size + " files).");
