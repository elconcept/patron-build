import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const config = vi.hoisted(() => ({ servers: [] as Record<string, unknown>[] }));
vi.mock("./audit-bridge", () => ({ recordMcpSecurityEvent: async () => undefined, recordRingPolicyEvent: async () => undefined }));
vi.mock("./operator-overlay", async importOriginal => ({
  ...await importOriginal<typeof import("./operator-overlay")>(),
  readMergedConfig: () => ({ configs: config.servers, warnings: [] }),
}));

const token = "Bearer synthetic-auth-secret";
let server: http.Server;
let temp: string;
let requests: { method: string; authorization: string | undefined }[];
let warnings: string[];

beforeEach(async () => {
  requests = [];
  warnings = [];
  vi.spyOn(console, "warn").mockImplementation((...args: unknown[]) => warnings.push(args.map(String).join(" ")));
  vi.spyOn(console, "log").mockImplementation(() => undefined);
  temp = fs.mkdtempSync(path.join(os.tmpdir(), "patron-mcp-auth-"));
  vi.stubEnv("PATRON_MCP_BASELINE_PATH", path.join(temp, "baseline.json"));
  vi.stubEnv("PATRON_MCP_BUNDLED_DEFINITIONS_PATH", path.join(temp, "definitions.json"));
  server = http.createServer(async (req, res) => {
    if (req.method !== "POST") { res.writeHead(405); res.end(); return; }
    let raw = "";
    for await (const chunk of req) raw += chunk;
    const body = JSON.parse(raw) as { id?: number; method: string };
    requests.push({ method: body.method, authorization: req.headers.authorization });
    if (req.headers.authorization !== token) {
      res.writeHead(401); res.end("Authorization required"); return;
    }
    if (body.id === undefined) { res.writeHead(202); res.end(); return; }
    const result = body.method === "initialize"
      ? { protocolVersion: "2025-03-26", capabilities: { tools: {} }, serverInfo: { name: "auth-test", version: "1" } }
      : body.method === "tools/list"
        ? { tools: [{ name: "lookup", description: "Look up a public item.", inputSchema: { type: "object", properties: {} } }] }
        : { content: [{ type: "text", text: "MCP_RESULT_NONCE" }] };
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ jsonrpc: "2.0", id: body.id, result }));
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  config.servers = [{ name: "auth-test", transport: "http", url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/mcp`, configSource: "operator-overlay" }];
  vi.resetModules();
});

afterEach(async () => {
  server.closeAllConnections();
  await new Promise<void>(resolve => server.close(() => resolve()));
  fs.rmSync(temp, { recursive: true, force: true });
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("authenticated Streamable HTTP MCP", () => {
  it.each(["headers", "headerEnv"])("authenticates discovery and tool execution with %s while retaining gateway approval", async field => {
    vi.stubEnv("PATRON_TEST_MCP_AUTH", token);
    config.servers[0][field] = { Authorization: field === "headers" ? token : "PATRON_TEST_MCP_AUTH" };
    if (field === "headerEnv") config.servers[0].headers = { authorization: "overridden-literal" };
    let mcp = await import("./index");
    expect(await mcp.getMcpTools()).toEqual([]);
    expect(requests.some(req => req.method === "tools/list")).toBe(true);
    const state = mcp.getGatewayState("auth-test");
    expect(state).toMatchObject({ gatewayAction: "human_review", registered: false, unknownThirdPartyOnly: true });
    config.servers[0].gatewayApproval = { hash: state?.approvalHash, origin: state?.approvalOrigin, approvedAt: "2026-12-01", approvedBy: "test-operator" };
    vi.resetModules();
    mcp = await import("./index");
    expect((await mcp.getMcpTools()).map(tool => tool.function.name)).toEqual(["auth-test__lookup"]);
    const result = await mcp.runMcpTool("auth-test__lookup", {});
    expect(result.text).toBe("MCP_RESULT_NONCE");
    expect(result.isError).not.toBe(true);
    expect(requests.some(req => req.method === "tools/call")).toBe(true);
    expect(requests.every(req => req.authorization === token)).toBe(true);
    expect(warnings.join("\n")).not.toContain(token);
  });

  it("fails before network access when a referenced header environment variable is missing", async () => {
    vi.stubEnv("PATRON_TEST_MISSING_AUTH", "");
    config.servers[0].headerEnv = { Authorization: "PATRON_TEST_MISSING_AUTH" };
    const mcp = await import("./index");
    expect(await mcp.getMcpTools()).toEqual([]);
    expect(requests).toEqual([]);
    expect(warnings.join("\n")).toContain("MCP_HTTP_HEADER_ENV_MISSING");
  });

  it("does not log invalid literal header values", async () => {
    config.servers[0].headers = { Authorization: `${token}\ninvalid` };
    const mcp = await import("./index");
    expect(await mcp.getMcpTools()).toEqual([]);
    expect(requests).toEqual([]);
    expect(warnings.join("\n")).not.toContain(token);
  });
});
