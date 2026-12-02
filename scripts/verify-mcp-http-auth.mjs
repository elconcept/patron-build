// Runs before npm install in the transactional source overlay stage. The SDK
// boundary is stubbed here; the copied Vitest regression uses the real SDK/HTTP.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import { stripTypeScriptTypes } from "node:module";

const root = path.resolve(process.argv[2] || "");
if (!process.argv[2]) throw new Error("Usage: node --experimental-vm-modules verify-mcp-http-auth.mjs UPSTREAM_DIR");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "patron-mcp-contract-"));
const token = "Bearer synthetic-auth-only";
async function check(headers, headerEnv, env, shouldConnect) {
  let connected = 0;
  let discovered = 0;
  const warnings = [];
  const context = vm.createContext({
    process: { env: { ...env, PATRON_MCP_BASELINE_PATH: path.join(dir, "baseline.json"), PATRON_MCP_BUNDLED_DEFINITIONS_PATH: path.join(dir, "definitions.json") } },
    console: { log() {}, warn(...args) { warnings.push(args.map(String).join(" ")); } },
    Headers, URL, __dirname: path.join(root, "backend/src/lib/mcp"),
  });
  const cfg = { name: "auth-test", transport: "http", url: "https://example.invalid/mcp", headers, headerEnv, configSource: "operator-overlay" };
  const external = {
    "@modelcontextprotocol/sdk/client/index.js": { Client: class {
      async connect(transport) { assert.equal(transport.headers.get("authorization"), token); connected++; }
      async listTools() { discovered++; return { tools: [] }; }
      async close() {}
    } },
    "@modelcontextprotocol/sdk/client/stdio.js": { StdioClientTransport: class { constructor() { throw new Error("Unexpected stdio connection"); } } },
    "@modelcontextprotocol/sdk/client/streamableHttp.js": { StreamableHTTPClientTransport: class {
      constructor(url, options) { assert.equal(url.href, cfg.url); this.headers = new Headers(options?.requestInit?.headers); }
    } },
    "../mcp-security": {
      APPROVED_PATRON_CONNECTORS: new Set(), awaitsOnlyThirdPartyApproval() {}, buildScanContext() {}, isOriginDriftFinding() {}, resolveOperatorApproval() {}, scanMcpRegistry: () => ({ perServer: [] }),
    },
    "./audit-bridge": { recordMcpSecurityEvent: async () => {}, recordRingPolicyEvent: async () => {} },
    "./operator-overlay": { operatorOverlayPath: () => path.join(dir, "operator.json"), readMergedConfig: () => ({ configs: [cfg], warnings: [] }), writeEnabledToOverlay() {}, writeGatewayApprovalToOverlay() {} },
  };
  const modules = new Map();
  function synthetic(id, exports) {
    if (modules.has(id)) return modules.get(id);
    const mod = new vm.SyntheticModule(Object.keys(exports), function () {
      for (const [name, value] of Object.entries(exports)) this.setExport(name, value);
    }, { context, identifier: id });
    modules.set(id, mod);
    return mod;
  }
  async function load(file) {
    if (modules.has(file)) return modules.get(file);
    const mod = new vm.SourceTextModule(stripTypeScriptTypes(fs.readFileSync(file, "utf8")), { context, identifier: file });
    modules.set(file, mod);
    await mod.link(async (specifier, referring) => {
      if (external[specifier]) return synthetic(specifier, external[specifier]);
      if (["fs", "os", "path"].includes(specifier)) return synthetic(specifier, await import(`node:${specifier}`));
      assert.ok(specifier.startsWith("."), `Unexpected MCP dependency: ${specifier}`);
      let next = path.resolve(path.dirname(referring.identifier), specifier);
      next = fs.existsSync(next + ".ts") ? next + ".ts" : path.join(next, "index.ts");
      return load(next);
    });
    return mod;
  }
  const main = await load(path.join(root, "backend/src/lib/mcp/index.ts"));
  await main.evaluate();
  await main.namespace.getMcpTools();
  assert.equal(connected, shouldConnect ? 1 : 0);
  assert.equal(discovered, shouldConnect ? 1 : 0);
  assert.ok(warnings.every(warning => !warning.includes(token)), "A header secret appeared in a connection log");
  return warnings;
}
try {
  await check({ Authorization: token }, undefined, {}, true);
  await check({ authorization: "overridden" }, { Authorization: "MCP_TEST_AUTH" }, { MCP_TEST_AUTH: token }, true);
  const missing = await check(undefined, { Authorization: "MCP_TEST_AUTH" }, {}, false);
  assert.ok(missing.some(warning => warning.includes("MCP_HTTP_HEADER_ENV_MISSING")));
  await check({ Authorization: token + "\ninvalid" }, undefined, {}, false);
  console.log("MCP HTTP contract verified: literal/env headers, env precedence, no unauthenticated fallback, redacted errors.");
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
