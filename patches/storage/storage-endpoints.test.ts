import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

let server: http.Server;
let internalEndpoint = "";
const requests: { method: string; path: string }[] = [];
const objects = new Map<string, Buffer>();

beforeAll(async () => {
  server = http.createServer(async (req, res) => {
    const pathname = new URL(req.url!, "http://storage.invalid").pathname;
    requests.push({ method: req.method!, path: pathname });
    if (req.method === "PUT") {
      const parts: Buffer[] = [];
      for await (const part of req) parts.push(Buffer.from(part));
      objects.set(pathname, Buffer.concat(parts));
      res.writeHead(200).end();
    } else if (req.method === "GET" && objects.has(pathname)) {
      res.writeHead(200).end(objects.get(pathname));
    } else if (req.method === "DELETE") {
      objects.delete(pathname);
      res.writeHead(204).end();
    } else {
      res.writeHead(404).end();
    }
  });
  server.listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  internalEndpoint = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
  requests.length = 0;
  objects.clear();
});

afterAll(async () => {
  server.closeAllConnections();
  await new Promise<void>(resolve => server.close(() => resolve()));
});

async function configured(publicEndpoint?: string) {
  vi.stubEnv("PATRON_STORAGE", "r2");
  vi.stubEnv("R2_ENDPOINT_URL", internalEndpoint);
  vi.stubEnv("R2_ACCESS_KEY_ID", "synthetic-access-key");
  vi.stubEnv("R2_SECRET_ACCESS_KEY", "synthetic-secret-for-test-only");
  vi.stubEnv("R2_BUCKET_NAME", "patron");
  vi.stubEnv("R2_PUBLIC_ENDPOINT_URL", publicEndpoint ?? "");
  return import("./storage");
}

describe("separate private S3 I/O and public signed downloads", () => {
  it("uses internal storage for put/get/delete while signing the public host and bucket path", async () => {
    const storage = await configured("https://patron.example.invalid");
    const key = "documents/test-user/test-document/plik testowy.pdf";
    const content = new TextEncoder().encode("synthetic file");
    await storage.uploadFile(key, content.buffer, "application/pdf");
    const signed = new URL((await storage.getSignedUrl(key, 90, "plik testowy.pdf"))!);
    expect(signed.origin).toBe("https://patron.example.invalid");
    expect(signed.pathname).toBe("/patron/documents/test-user/test-document/plik%20testowy.pdf");
    expect(signed.searchParams.get("X-Amz-SignedHeaders")).toContain("host");
    expect(signed.searchParams.get("X-Amz-Expires")).toBe("90");
    expect(signed.searchParams.get("X-Amz-Signature")).toMatch(/^[a-f0-9]{64}$/);
    expect(signed.searchParams.get("response-content-disposition")).toContain("plik testowy.pdf");
    expect(Buffer.from((await storage.downloadFile(key))!).toString()).toBe("synthetic file");
    expect(await storage.deleteFile(key)).toBe(true);
    expect(requests.map(r => r.method)).toEqual(["PUT", "GET", "DELETE"]);
    expect(requests.every(r => r.path.startsWith("/patron/documents/"))).toBe(true);
  });

  it("retains the existing endpoint when no separate public endpoint is configured", async () => {
    const storage = await configured();
    const signed = new URL((await storage.getSignedUrl("documents/u/d/source.pdf"))!);
    expect(signed.origin).toBe(internalEndpoint);
    expect(signed.pathname).toBe("/patron/documents/u/d/source.pdf");
    expect(requests).toHaveLength(0);
  });
});
