# Changelog

Incremental record of this deployment recipe and its verified operations. Entries are appended as work progresses. Times use Europe/Warsaw; secrets, document contents and private deployment payloads are excluded.

## 2026-11-29 04:26 CET — Automatic-update hardgate baseline

Recorded retrospectively when this changelog was introduced. Source commits: `fa53fce`, `9504411`, `89defb4`.

- Replaced one-time Windows resource edits with an external persistent overlay, current-resource recipes, official-installer handoff, launcher and watcher.
- Added hourly upstream builds, completed backend/frontend pair manifests and automatic scoped Docker reconciliation through the existing WUD instance.
- Verified a natural-timer Docker rollout, recovery from a real Docker API 1.43 network error, and a WUD restart that left the current pair unchanged.
- Completed two genuine official Windows 1.4.0 reinstalls and a normal launcher restart with profile, private configuration, update feed and Business selection preserved.
- Installed Business Codex → capability-compatible GPT Web routing, one free-only OpenRouter choice, and the private Azure ADI bridge through Patron's existing OCR command contract.
- Verified OCR, local 384-dimensional multilingual E5 embeddings, document reads, audit and MCP status on both deployments. Removed synthetic fixtures and installation staging; no application/database backups were created.
- Published [the complete verification record](docs/update-hardgate-verification-2026-11-29.md).

## 2026-11-29 04:35 CET — Consolidation started; Gemini embedding remains research-only

Status: inspection and design in progress; no deployment relocation has yet been performed.

- Accepted the requested target name `patrom-stack`: one directory under the DS1821+ Docker share, containing Patron, the unified overlay package, Supabase and MinIO, with one reproducible orchestration entry point.
- Confirmed that the running deployment is already on DS1821+. The work consolidates its separate project/directory boundaries on that host.
- Preserved the upstream-update hardgate and the operator's existing authorization for autonomous homelab changes without backups or repeated confirmations.
- Explicit approval boundary: Gemini embedding is research only. Do not replace the active embedder, create an embedding adapter, send documents to Gemini embedding APIs or reindex with Gemini before separate operator approval.
- Investigated the MCP badge: its live 24-hour snapshot contained 18 informational decisions, three `human_review` events and zero `denied` events. The three review events concern repeated startup scans of the same connector; they are not three separate detected attacks.
- Identified missing persistence for the Docker MCP operator/drift-baseline directory. Include this state in the consolidated layout without approving connectors or weakening gateway policy.

## 2026-11-29 04:50 CET — Target prepared; private configuration staged; research completed

Status: preparation only; the original application services and data remain in place.

- Confirmed the exact target `/volume2/docker/patrom-stack`, created it through the NAS API and verified a bounded materializer can write its public preparation record under the authenticated NAS owner's UID.
- Staged the four existing private environment files and Caddy configuration byte-for-byte into the new root. Source files were read-only; the materializer had no network, no Docker socket, a read-only root filesystem and no added capabilities. It emitted file names, sizes and equality results only. The source files are root-owned mode 0600, so their ordinary owning UID was required to read them. No application data was moved or stopped in this step.
- Selected one externally managed Compose lifecycle whose `up`/`recreate` operation resolves the completed pair manifest each time; added the pair A → WUD pair B → recreate pair B acceptance condition. Shared updater serialization and durable private inputs are explicit review gates.
- Prepared a unified overlay package and file-based OCR startup. Independent review identified malformed-token and private-module exception paths that could expose credentials; fixes and focused regression tests are required before acceptance/publication of that runtime.
- Completed the [MCP decision/configuration guide](docs/mcp-decisions-and-servers.md). The current `eu-sparql` review is a confirmed input/output-description heuristic false positive; no approval or policy change was performed.
- Completed [Gemini embedding impact research](docs/research/2026-11-29-gemini-embedding-overlay.md). It covers native OmniRoute support, SQLite vector dimensions, model-space isolation, full reindexing, query/document formatting and multimodal limits. **Gemini remains unapproved and unimplemented; the active embedder is unchanged.**

## 2026-11-29 04:55 CET — Unified overlay package accepted

Status: public runtime implementation accepted; live service cutover is still pending.

- Added `overlay/package.json` as the explicit public index for Docker, Windows, OCR and free-pool modules, with one package guide and unchanged private-input boundaries.
- Added file-based OCR startup using retained private converter/credential/token files and the existing OCR data/cache directory. Startup executes the selected public service and pinned requirements, not stale service code retained in a volume.
- Added optional read-only token-file authentication to the OCR relay while preserving the Windows/direct-environment token path.
- Closed the two independent-review findings: invalid bearer tokens fail with static diagnostics before any HTTP request or service/dependency startup; private-module syntax errors, warnings and client construction errors do not print tested credential markers.
- Focused final verification passed 15 Python OCR tests and four Node relay tests. Independent review reran the two targeted Python regressions and all four relay tests; all six passed without live provider calls.
- Published the initial incremental changelog, consolidation design and completed research in `e1a8fe6`. The active embedding model and MCP approval policy remain unchanged.
