// Server storage only. Keep the upstream chunker, FTS5, sqlite-vec and graph
// ranking code. Neither the per-write scratch index nor the search cache has a file.
import { createServerSupabase } from "../supabase";
import { getDb, isVecEnabled, newMemoryIndex, searchIndex } from "../db/sqlite-connection";
import { resolveToDocLinks } from "../graph";
import { clearDocumentIndex } from "./indexer";

type Piece = {
  id: number;
  document_id: string;
  chunk_index: number;
  content: string;
  page_no: number | null;
  source_offset_start: number | null;
  source_offset_end: number | null;
  embedding_model: string | null;
  embedding: string | null;
  created_at: string;
};
type Row = (number | string | null)[];
type Revision = {
  document_id: string;
  revision: string;
  pieces: Piece[];
  ranking: { entities: Row[]; edges: Row[]; events: Row[]; roles: Row[] };
};

// Stable column order for the derived graph. Local integer IDs never cross
// document boundaries. Entity IDs and edges already have UUIDs in Patron.
const entities = "id,document_id,entity_type,value,value_normalized,confidence,source_offset_start,source_offset_end,rule_id,metadata,source,created_at";
const edges = "id,from_doc_id,to_doc_id,to_entity_id,relation,confidence,source_entity_id,extracted_at,status,origin,run_id";
const events = "document_id,frame_index,span_start,span_end,created_at";
const roles = "event_id,role,value_normalized,created_at";

export async function persistIndex<T>(doc: string, build: () => Promise<T>): Promise<T> {
  const index = newMemoryIndex();
  try {
    const result = await searchIndex.run(index, build);
    const db = index.conn;
    const vectors = new Map<number, string>();
    if (index.vec) {
      for (const row of db.prepare("select rowid,embedding from vec_chunks").iterate() as Iterable<{rowid:number;embedding:Buffer}>) {
        const bytes = Uint8Array.from(row.embedding);
        vectors.set(row.rowid, JSON.stringify(Array.from(new Float32Array(bytes.buffer))));
      }
    }
    const pieces = (db.prepare("select * from doc_chunks order by chunk_index").all() as Piece[])
      .map(row => ({...row, embedding: vectors.get(row.id) ?? null}));
    const metadata = {
      entities: db.prepare(`select ${entities} from extracted_entities`).raw().all(),
      edges: db.prepare(`select ${edges} from citation_graph`).raw().all(),
      events: db.prepare(`select id,${events} from events order by id`).raw().all(),
      roles: db.prepare(`select ${roles} from event_roles order by id`).raw().all(),
    };
    const { error } = await createServerSupabase().rpc("patron_replace_index", {doc,pieces,metadata});
    if (error) throw new Error("PostgreSQL index write failed");
    return result;
  } finally {
    index.conn.close();
  }
}

function restore(doc: Revision) {
  const db = getDb();
  const chunk = db.prepare("insert into doc_chunks (id,document_id,chunk_index,content,page_no,source_offset_start,source_offset_end,embedding_model,created_at) values (?,?,?,?,?,?,?,?,?)");
  const fts = db.prepare("insert into doc_chunks_fts(rowid,content) values (?,?)");
  const vector = isVecEnabled() ? db.prepare("insert into vec_chunks(rowid,embedding) values (?,?)") : null;
  for (const r of doc.pieces) {
    if (!Number.isSafeInteger(r.id) || r.document_id !== doc.document_id) throw new Error("Invalid index row");
    chunk.run(r.id, r.document_id, r.chunk_index, r.content, r.page_no,
      r.source_offset_start, r.source_offset_end, r.embedding_model, r.created_at);
    fts.run(r.id, r.content);
    if (vector && r.embedding) {
      const values = Float32Array.from(JSON.parse(r.embedding));
      vector.run(BigInt(r.id), Buffer.from(values.buffer));
    }
  }
  const insert = (table: string, columns: string) => db.prepare(
    `insert into ${table} (${columns}) values (${columns.split(",").map(() => "?").join(",")})`);
  const entity = insert("extracted_entities", entities);
  const edge = insert("citation_graph", edges);
  const event = insert("events", events);
  const role = insert("event_roles", roles);
  for (const row of doc.ranking.entities) entity.run(...row);
  for (const row of doc.ranking.edges) edge.run(...row);
  const ids = new Map<Row[number], number | bigint>();
  for (const [id, ...row] of doc.ranking.events) ids.set(id, event.run(...row).lastInsertRowid);
  for (const [id, ...row] of doc.ranking.roles) role.run(ids.get(id), ...row);
}

let cache: ReturnType<typeof newMemoryIndex> | undefined;
const revisions = new Map<string, string>();
let queue: Promise<void> = Promise.resolve();

// Do not change the in-memory corpus during an async query embedding. Each
// request refreshes from a single PG snapshot before applying Patron's scope.
export function searchPostgres<T>(rank: () => Promise<T>): Promise<T> {
  const task = queue.then(async () => {
    const { data, error } = await createServerSupabase().rpc("patron_index_delta", {
      known: Object.fromEntries(revisions),
    });
    if (error || !data) throw new Error("PostgreSQL index read failed");
    const { removed, changed } = data as { removed: string[]; changed: Revision[] };
    const index = cache ??= newMemoryIndex();
    return searchIndex.run(index, () => {
      if (removed.length || changed.length) {
        index.conn.transaction(() => {
          for (const id of removed) clearDocumentIndex(id);
          for (const doc of changed) {
            clearDocumentIndex(doc.document_id);
            restore(doc);
          }
          resolveToDocLinks(index.conn);
        })();
        for (const id of removed) revisions.delete(id);
        for (const doc of changed) revisions.set(doc.document_id, doc.revision);
      }
      return rank();
    });
  });
  queue = task.then(() => undefined, () => undefined);
  return task;
}
