import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const upstream = process.argv[2];
if (!upstream) throw new Error("Usage: node verify-ocr-patch.mjs UPSTREAM_DIR");
const configure = fileURLToPath(new URL("./configure-ocr.mjs", import.meta.url));
const sources = ["backend/src/lib/convert/ocrRunner.ts", "backend/src/lib/documentIngest.ts", "backend/src/lib/chat/tool-dispatch.ts", "backend/src/lib/convert/toMarkdown.ts"];
const tests = ["backend/src/lib/convert/ocrRunner.pdf.test.ts", "backend/src/lib/documentIngest.ocr.test.ts", "backend/src/lib/chat/read-document-ocr.test.ts", "backend/src/lib/convert/toMarkdown.fallback.test.ts"];
const root = fs.mkdtempSync(path.join(os.tmpdir(), "patron-ocr-patch-test-"));
const run = () => spawnSync(process.execPath, [configure, root], { encoding: "utf8" });
function seed() {
  fs.rmSync(root, { recursive: true, force: true });
  fs.mkdirSync(root, { recursive: true });
  for (const file of sources) {
    const source = spawnSync("git", ["show", `HEAD:${file}`], { cwd: upstream, encoding: "utf8" });
    assert.equal(source.status, 0, source.stderr);
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), source.stdout);
  }
}
try {
  seed();
  const first = run();
  assert.equal(first.status, 0, first.stderr);
  for (const file of tests) assert.ok(fs.existsSync(path.join(root, file)));
  const contents = [...sources, ...tests].map((file) => fs.readFileSync(path.join(root, file), "utf8"));
  const second = run();
  assert.equal(second.status, 0, second.stderr);
  assert.deepEqual([...sources, ...tests].map((file) => fs.readFileSync(path.join(root, file), "utf8")), contents);

  seed();
  fs.writeFileSync(path.join(root, sources[1]), "upstream implementation replaced\n");
  const before = fs.readFileSync(path.join(root, sources[0]), "utf8");
  const drift = run();
  assert.notEqual(drift.status, 0);
  assert.match(drift.stderr, /changed upstream/);
  assert.equal(fs.readFileSync(path.join(root, sources[0]), "utf8"), before);
  for (const file of tests) assert.ok(!fs.existsSync(path.join(root, file)));
  console.log("OCR patch: applies, is idempotent, and rejects upstream drift without partial edits");
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
