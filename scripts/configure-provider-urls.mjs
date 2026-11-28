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

// Keep the upstream Responses API, message format, streaming and model IDs.
// OPENAI_BASE_URL follows OpenAI SDK convention: it includes /v1.
replaceOnce(
  "backend/src/lib/llm/openai.ts",
  'const OPENAI_RESPONSES_URL = "https://api.openai.com/v1/responses";',
  'const OPENAI_RESPONSES_URL = (process.env.OPENAI_BASE_URL?.trim() || "https://api.openai.com/v1").replace(/\\/+$/, "") + "/responses";'
);

// The Anthropic SDK adds /v1/messages itself; its base URL is the server root.
replaceOnce(
  "backend/src/lib/llm/claude.ts",
  'return new Anthropic({ apiKey: apiKeyValue });',
  'return new Anthropic({ apiKey: apiKeyValue, baseURL: process.env.ANTHROPIC_BASE_URL?.trim() || undefined });'
);
