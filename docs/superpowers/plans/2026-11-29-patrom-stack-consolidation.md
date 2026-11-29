# DS1821+ Patron stack consolidation implementation plan

> **For agentic workers:** Use Superpowers implementation and independent review workflows. The operator has already authorized migration without further confirmations. Gemini embedding deployment remains explicitly prohibited until separately approved.

**Goal:** Consolidate Patron, its overlay services, Supabase and MinIO into one reproducible `patrom-stack` project and directory while preserving automatic upstream updates.

**Architecture:** A public parameterized Compose/deployment recipe consumes a completed image-pair manifest and private host inputs. One overlay package contains the existing platform adapters and independent OCR/free-pool services. Shared gateway, tunnel and WUD infrastructure remain external; WUD's Patron scope follows the new project.

**Tech Stack:** Docker Compose / Portainer, Docker Engine API 1.43, Node and Python, existing official service images and Patron build pipeline.

**Spec:** `docs/superpowers/specs/2026-11-29-patrom-stack-design.md`

## Global constraints

- Exact project/root name: `patrom-stack`; target `/volume2/docker/patrom-stack` on DS1821+, current Portainer environment 3.
- Preserve official upstream updates and matched backend/frontend image publication/reconciliation.
- One application-owned persistent root under the Docker share; no private values in public sources or logs.
- Retain local multilingual E5-small embeddings at dimension 384; Gemini is research only and requires later approval before implementation or inference.
- Preserve MCP state without approving connectors or weakening enforcement.
- No backups or repeated confirmation prompts. Respect actual tool/access-control boundaries and report concrete blockers.
- Root maintains append-only milestone entries in `CHANGELOG.md`.

## Review focus

- A cold recreate must not independently select mismatched moving image tags.
- Service names, aliases, port bindings and authentication references must still resolve after project/network consolidation.
- Every named or bind-mounted scoped persistent directory, including OCR budget and MCP baseline, must be accounted for.
- The scoped updater must not race storage movement or retain the old Compose project scope.
- After an automatic pair A → B update, the authoritative recreation path must resolve B again; a stale GUI redeploy is not a supported alternate path.
- Private materialization must not expose keys, overwrite unrelated files or claim success when a tool boundary prevented migration.

### Task 1 — Inventory and package boundary

Files: this plan, its spec, `CHANGELOG.md`, `overlay/README.md`, `overlay/package.json`.

- [x] Identify the exact NAS, Docker endpoint and current application stacks.
- [x] Record current bind and named-volume dependencies and the research-only boundary.
- [x] Confirm Docker share mapping, all service aliases/ports and updater configuration.
- [x] Define one public overlay package index with existing runtime entry points and private-input boundaries.
- [x] Append the chosen architecture and verified host path to the changelog.

### Task 2 — Reproducible project recipe

Files: create a focused `deployment/patrom-stack/` recipe, materialization/validation entry point, examples and operational README.

Consumes: complete current service inventory; public overlay package index; completed-pair manifest; private host configuration.
Produces: one validated project definition with all 17 scoped services, current immutable Patron digests and persistent paths below one root.

- [x] Write focused failing checks for paired-digest selection, path containment, complete service/mount coverage and secrets-free public output.
- [x] Implement the public recipe and private materialization contract, preserving native image/configuration interfaces.
- [x] Validate the exact rendered project before live changes; verify entry-point repeatability without touching live data.
- [x] Obtain independent review of the recipe and migration sequence; fix material findings.
- [x] Record recipe completion in the changelog and publish the reproducible sources.

### Task 3 — Controlled same-host consolidation

Consumes: reviewed rendered project and exact storage map from Task 2.
Produces: one running project with the existing application state and compatible automatic updater.

- [x] Serialize against the existing Patron reconciler and stop only the scoped application services for consistent storage relocation.
- [x] Materialize the new root and transfer existing state through authorized, bounded operations without creating backups or exposing secrets.
- [x] Deploy the single project and retire the superseded application stacks after the new services are healthy.
- [x] Update only WUD's Patron project/state scope and release migration serialization.
- [ ] Verify every scoped persistent mount and remove temporary migration resources.
- [x] Append actual deployment evidence and any concrete limitation to the changelog.

### Task 4 — Acceptance and user explanations

Files: consolidated verification record, `docs/mcp-decisions-and-servers.md`, `docs/research/2026-11-29-gemini-embedding-overlay.md`, `CHANGELOG.md`.

- [ ] Verify domain routes, authentication, audit and current MCP decisions after consolidation.
- [ ] Reuse cached synthetic OCR fixtures to verify document ingestion, local 384-dimensional vectors and Business document reads without unnecessary Azure resubmission.
- [x] Verify Windows can still reach shared OCR and gateway services.
- [ ] Exercise project recreation and prove unchanged MCP baseline fingerprints, PostgreSQL identity/authentication, signed MinIO reads and updater current-pair recognition.
- [x] Explain exact decision-counter semantics, the current connector review reason and native MCP configuration procedure.
- [x] Complete sourced Gemini impact research without changing the active embedder or issuing embedding requests.
- [ ] Review the whole result, scan public changes for private values, publish final evidence and append the completion milestone.

### Task 5 — Close the PostgreSQL schema-update hardgate gap

Added after inspecting the exact upstream migration runner and live ledger. The original paired-image updater covers application replacement but does not execute PostgreSQL DDL. Windows SQLite runs its upstream migrations automatically. This additional task is necessary to meet the already authorized automatic-update requirement.

Files: a self-contained `overlay/docker/postgres.mjs` module and focused tests; exact-source migration catalog publication; integration with the scoped reconciler and consolidated lifecycle; verification report and changelog.

- [x] Compare every current official PostgreSQL migration ID/name/full-file checksum with the live ledger: 24 files, 24 matching rows, no pending migration or drift.
- [x] Prove the native PostgreSQL execution contract with temporary objects and rolled-back transactions: multi-statement SQL and nested DO work; transaction-control commands are rejected inside dynamic execution.
- [x] Publish exact-revision, checksummed UP-only migration input with the completed application pair, independently verifiable by both lifecycle entry points.
- [x] Implement atomic pending migrations and ledger writes under a database advisory lock and shared durable updater journal; validate retained database identity and historical checksums. Native isolated migration tests passed; the retained database has no pending SQL.
- [x] Stop application writers before changing schema. After a committed or ambiguous DDL operation, recover forward to the compatible new application rather than presenting an image rollback as a database rollback.
- [x] Verify idempotence on the current 24-row live ledger and rollback/retry behavior in isolated synthetic migration tests.
- [ ] Obtain independent review, publish the release, observe automatic application replacement in the consolidated project, then recreate the same completed pair.
- [ ] Add the observed result and limits to the hardgate report without erasing the earlier image-update and Windows evidence.
