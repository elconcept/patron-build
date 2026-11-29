// The external identity/database boundaries are replaced with test fixtures;
// the real auth middleware, HTTP routes, SQLite index and deletion code run.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const embeddingGate = vi.hoisted(() => ({
  wait: undefined as Promise<void> | undefined,
  started: undefined as (() => void) | undefined,
}));

vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({ auth: { getUser: async (token: string) => ({
    data: { user: token === "synthetic-admin-session"
      ? { id: "synthetic-user", email: "admin@example.invalid" }
      : token === "synthetic-member-session"
        ? { id: "synthetic-member", email: "member@example.invalid" } : null },
  }) } }),
}));
vi.mock("../lib/supabase", async () => {
  const shim = await import("../lib/db/supabase-shim");
  return { createServerSupabase: () => shim.createSqliteClient(), isSqliteBackend: () => false };
});
vi.mock("../lib/retrieval/embeddings", () => ({
  EMBED_MODEL: "synthetic-test-embedder",
  embed: async (texts: string[]) => {
    embeddingGate.started?.();
    await embeddingGate.wait;
    return texts.map(() => Float32Array.from({ length: 384 }, (_, i) => i === 0 ? 1 : 0));
  },
}));

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "patron-server-retrieval-"));
let server: http.Server;
let base = "";
let conn: typeof import("../lib/db/sqlite-connection");
let indexer: typeof import("../lib/retrieval/indexer");
let db: ReturnType<typeof import("../lib/db/supabase-shim").createSqliteClient>;

beforeAll(async () => {
  vi.stubEnv("PATRON_DB_BACKEND", "supabase");
  vi.stubEnv("PATRON_DB_PATH", path.join(dir, "persistent", "patron.db"));
  vi.stubEnv("PATRON_STORAGE", "fs");
  vi.stubEnv("PATRON_STORAGE_DIR", path.join(dir, "files"));
  vi.stubEnv("PATRON_DISABLE_VEC", "");
  vi.stubEnv("PATRON_EMBED_MODEL", "synthetic-test-embedder");
  vi.stubEnv("SUPABASE_URL", "http://identity.example.invalid");
  vi.stubEnv("SUPABASE_SECRET_KEY", "synthetic-service-key");
  vi.stubEnv("PATRON_ADMIN_EMAILS", "admin@example.invalid");
  conn = await import("../lib/db/sqlite-connection");
  indexer = await import("../lib/retrieval/indexer");
  db = (await import("../lib/db/supabase-shim")).createSqliteClient();
  const express = (await import("express")).default;
  const app = express();
  app.use(express.json());
  app.use("/api/status", (await import("./health")).healthRouter);
  app.use("/single-documents", (await import("./documents")).documentsRouter);
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  server?.closeAllConnections();
  if (server) await new Promise<void>(resolve => server.close(() => resolve()));
  conn?.closeDb();
  vi.unstubAllEnvs();
  fs.rmSync(dir, { recursive: true, force: true });
});

const headers = { Authorization: "Bearer synthetic-admin-session" };
const chunks = (id: string) => (conn.getDb().prepare("select count(*) n from doc_chunks where document_id = ?").get(id) as { n: number }).n;
async function document(projectId: string | null = null, indexed = true) {
  db = (await import("../lib/db/supabase-shim")).createSqliteClient();
  const inserted = await db.from("documents").insert({ user_id: "synthetic-user", project_id: projectId,
    filename: "synthetic.pdf", file_type: "pdf", status: "ready" }).select("id").single();
  if (inserted.error) throw inserted.error;
  const id = (inserted.data as { id: string }).id;
  if (indexed) {
    await indexer.indexDocument(id, "Umowa testowa. Czynsz wynosi sto jednostek. Sygn. akt III CZP 11/13.");
    expect(chunks(id)).toBeGreaterThan(0);
  }
  return id;
}

describe("Supabase metadata with a persistent local retrieval index", () => {
  it("keeps missing sessions and non-admin sessions outside the status endpoint", async () => {
    expect((await fetch(`${base}/api/status`)).status).toBe(401);
    expect((await fetch(`${base}/api/status`, { headers: { Authorization: "Bearer synthetic-member-session" } })).status).toBe(403);
  });

  it("reports vector initialization and stored embedder metadata in server mode", async () => {
    const id = await document();
    conn.closeDb(); // Simulates a new process against the same configured volume.
    const result = await fetch(`${base}/api/status`, { headers });
    expect(result.status).toBe(200);
    const body = await result.json();
    expect(body.vector.enabled).toBe(true);
    expect(body.embedder).toEqual({ model: "synthetic-test-embedder", dim: "384" });
    expect(chunks(id)).toBeGreaterThan(0);
    expect(fs.existsSync(path.join(dir, "persistent", "patron.db"))).toBe(true);
  });

  it("deletes the selected document index in Supabase mode and retains another document", async () => {
    const removed = await document();
    const retained = await document();
    const response = await fetch(`${base}/single-documents/${removed}`, { method: "DELETE", headers });
    expect(response.status).toBe(204);
    expect(chunks(removed)).toBe(0);
    expect(chunks(retained)).toBeGreaterThan(0);
    expect((conn.getDb().prepare("select count(*) n from extracted_entities where document_id = ?").get(removed) as { n: number }).n).toBe(0);
  });

  it("clears case retrieval artifacts in Supabase mode before removing metadata", async () => {
    const project = await db.from("projects").insert({ user_id: "synthetic-user", name: "Synthetic case" }).select("id").single();
    if (project.error) throw project.error;
    const projectId = (project.data as { id: string }).id;
    const id = await document(projectId);
    const report = await (await import("../lib/rodo/forget")).forgetCase(projectId, db as never);
    expect(report.failures).toEqual([]);
    expect(report.ragCleared).toBe(1);
    expect(chunks(id)).toBe(0);
  });

  it("does not resurrect a deleted document after an in-flight embedding or a late queued job", async () => {
    const id = await document(null, false);
    const queue = await import("../lib/retrieval/index-queue");
    let release!: () => void;
    embeddingGate.wait = new Promise<void>(resolve => { release = resolve; });
    const started = new Promise<void>(resolve => { embeddingGate.started = resolve; });
    queue.scheduleIndexing(id, "Synthetic content waiting for its embedding.");
    await started;
    try {
      const response = await fetch(`${base}/single-documents/${id}`, { method: "DELETE", headers });
      expect(response.status).toBe(204);
    } finally {
      release();
      embeddingGate.wait = undefined;
      embeddingGate.started = undefined;
      await queue.flushIndexQueue();
    }
    expect(chunks(id)).toBe(0);
    queue.scheduleIndexing(id, "A late ingest callback must not resurrect removed content.");
    await queue.flushIndexQueue();
    expect(chunks(id)).toBe(0);
  });

  it("cancels a case document still waiting for an index queue slot", async () => {
    const project = await db.from("projects").insert({ user_id: "synthetic-user", name: "Queued synthetic case" }).select("id").single();
    if (project.error) throw project.error;
    const projectId = (project.data as { id: string }).id;
    const id = await document(projectId, false);
    const queue = await import("../lib/retrieval/index-queue");
    let release!: () => void;
    const held = new Promise<void>(resolve => { release = resolve; });
    const blockers = Array.from({ length: queue.INDEX_CONCURRENCY }, () => queue.enqueueIndexJob(() => held));
    queue.scheduleIndexing(id, "Synthetic queued case evidence.");
    expect(queue.indexQueueStats().pending).toBe(1);
    try {
      const report = await (await import("../lib/rodo/forget")).forgetCase(projectId, db as never);
      expect(report.failures).toEqual([]);
    } finally {
      release();
      await Promise.all(blockers);
      await queue.flushIndexQueue();
    }
    expect(chunks(id)).toBe(0);
  });
});
