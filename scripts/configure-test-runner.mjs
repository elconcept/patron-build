// Run TypeScript subprocess tests through Node's supported loader, without the
// tsx CLI watch/IPC server. This does not change application or test assertions.
import fs from "node:fs";
import path from "node:path";
const root = process.argv[2];
if (!root) throw new Error("Usage: node configure-test-runner.mjs UPSTREAM_DIR");
for (const relative of ["backend/test/audit-chain-scripts.test.ts", "backend/src/lib/rodo-delete-sqlite.test.ts"]) {
  const file = path.join(root, relative);
  let text = fs.readFileSync(file, "utf8");
  const before = 'spawnSync(process.execPath, [TSX, ';
  const after = 'spawnSync(process.execPath, ["--import", "tsx", ';
  if (text.includes(after)) continue;
  if (text.split(before).length !== 2) throw new Error("Subprocess test launcher drift: " + relative);
  text = text.replace(before, after)
    .replace('const TSX = path.join(BACKEND, "node_modules", "tsx", "dist", "cli.mjs");\n', '');
  fs.writeFileSync(file, text);
}
