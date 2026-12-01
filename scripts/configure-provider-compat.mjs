import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const root = path.resolve(process.argv[2] || "");
if (!process.argv[2]) throw new Error("Usage: configure-provider-compat.mjs UPSTREAM_DIR");
const assets = fileURLToPath(new URL("../patches/", import.meta.url));
const patches = ["openai-continuation.patch", "current-model-pricing.patch", "openrouter-custom-base.patch"];
const pending = [];
for (const name of patches) {
  const file = path.join(assets, name);
  const check = spawnSync("git", ["apply", "--check", file], { cwd: root, encoding: "utf8" });
  if (check.status === 0) pending.push(file);
  else if (spawnSync("git", ["apply", "--reverse", "--check", file], { cwd: root }).status !== 0) {
    throw new Error("Provider compatibility patch drift: " + name + "\n" + check.stderr);
  }
}
for (const file of pending) {
  const result = spawnSync("git", ["apply", file], { cwd: root, encoding: "utf8" });
  if (result.status !== 0) throw new Error(result.stderr);
}
for (const [source, target] of [
  ["responses/openai-continuation.test.ts", "openai-continuation.test.ts"],
  ["pricing/current-model-pricing.test.ts", "current-model-pricing.test.ts"],
  ["openrouter/openrouter-custom-base.test.ts", "openrouter-custom-base.test.ts"],
]) fs.copyFileSync(path.join(assets, source), path.join(root, "backend/src/lib/llm", target));
console.log("Configured native Responses continuation, compatible custom gateway usage and current model estimates.");
