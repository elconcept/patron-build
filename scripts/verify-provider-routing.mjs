import assert from "node:assert/strict";
import path from "node:path";
import { pathToFileURL } from "node:url";

const root = process.argv[2];
if (!root) throw new Error("Usage: node --experimental-strip-types verify-provider-routing.mjs UPSTREAM_DIR");
process.env.OPENAI_API_KEY = "test-server-key";
process.env.OPENAI_BASE_URL = "https://gateway.example/v1/";
process.env.OPENAI_MODEL_MAP_JSON = JSON.stringify({ "source-model": "gateway-alias" });
const calls = [];
globalThis.fetch = async (url, init) => {
  calls.push({ url: String(url), body: JSON.parse(init.body), headers: init.headers });
  return new Response(JSON.stringify({ output_text: "ok" }), { status: 200 });
};
const { completeOpenAIText } = await import(pathToFileURL(path.join(root, "backend/src/lib/llm/openai.ts")).href);
assert.equal(await completeOpenAIText({ model: "source-model", user: "ping" }), "ok");
assert.equal(calls[0].url, "https://gateway.example/v1/responses");
assert.equal(calls[0].body.model, "gateway-alias");
assert.equal(calls[0].headers.Authorization, "Bearer test-server-key");
await completeOpenAIText({ model: "source-model", user: "ping", apiKeys: { openai: "test-user-key" } });
assert.equal(calls[1].url, "https://api.openai.com/v1/responses");
assert.equal(calls[1].body.model, "source-model");
assert.equal(calls[1].headers.Authorization, "Bearer test-user-key");
await completeOpenAIText({ model: "unmapped-model", user: "ping" });
assert.equal(calls[2].body.model, "unmapped-model");
console.log("Provider routing verified: server aliases, direct user keys, unmapped model fallback");
