import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const root = path.resolve(process.argv[2] || "");
if (!process.argv[2]) throw new Error("Usage: configure-mcp-http-auth.mjs UPSTREAM_DIR");
const assets = fileURLToPath(new URL("../patches/", import.meta.url));
const patch = path.join(assets, "mcp-http-auth.patch");
const check = spawnSync("git", ["apply", "--check", patch], { cwd: root, encoding: "utf8" });
if (check.status === 0) {
  const result = spawnSync("git", ["apply", patch], { cwd: root, encoding: "utf8" });
  if (result.status !== 0) throw new Error(result.stderr);
} else if (spawnSync("git", ["apply", "--reverse", "--check", patch], { cwd: root }).status !== 0) {
  throw new Error("MCP HTTP authentication patch drift: " + check.stderr);
}
fs.copyFileSync(path.join(assets, "mcp/http-auth.test.ts"), path.join(root, "backend/src/lib/mcp/http-auth.test.ts"));
console.log("Configured authenticated Streamable HTTP MCP without changing connector approval gates.");
