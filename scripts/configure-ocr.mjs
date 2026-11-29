import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const root = process.argv[2];
if (!root) throw new Error("Usage: node configure-ocr.mjs UPSTREAM_DIR");
const patch = fileURLToPath(new URL("../patches/ocr-scanned-pdf.patch", import.meta.url));
const apply = (args) => spawnSync("git", ["apply", ...args, patch], {
  cwd: path.resolve(root), encoding: "utf8",
});

// Check the entire patch before writing anything. Upstream drift must stop
// the build; an already-applied patch is safe to run again.
const check = apply(["--check"]);
if (check.status === 0) {
  const result = apply([]);
  if (result.status !== 0) throw new Error(result.stderr || "OCR patch failed");
  console.log("OCR: scanned PDF rasterisation, attached-scan reading and visible ingest failures applied");
} else if (apply(["--reverse", "--check"]).status === 0) {
  console.log("OCR: patch already applied");
} else {
  throw new Error("OCR implementation changed upstream; inspect the scanned-PDF patch before building.\n" + check.stderr);
}
