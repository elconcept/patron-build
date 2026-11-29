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

## 2026-11-29 05:05 CET — Private inputs retained; recreation review findings being closed

Status: preparation and review fixes; no application data has been moved and no application service has been stopped.

- Published the accepted overlay package in `7141032`; its matched-image CI run `46222552317` completed successfully.
- Materialized the unchanged private Azure converter and credentials, OCR token, dedicated Free LLM management configuration and existing MCP baseline in the new root. Byte comparisons passed; no credential values were emitted. The temporary credential-bearing materializer was removed after a successful exit.
- Retained the OCR bridge's existing `10.0.10.201:8097` binding and added explicit group access for the backend and OCR users. Enrolled the DS1821 Docker engine by ID and root path for later lifecycle validation.
- Independent review of the 17-service recipe identified concrete recreation risks: empty or mistyped data paths, an unlocked offline render, inherited shell variables overriding private inputs, an unfinished updater journal and an unintended Docker daemon. The implementation is closing these findings before cutover.
- Required automatic runner selection from the completed manifest's exact recipe revision, so future recreation does not retain old deployment logic while loading a new template. Gemini embedding remains research-only.

## 2026-11-29 05:12 CET — Runtime configuration and private-file access verified

Status: pre-cutover validation; original services continue running.

- Compared 60 staged configuration values against the existing backend, frontend, Supabase Studio, PostgreSQL and MinIO processes using salted equality checks. Provider routes/keys, application storage/authentication and tested database/object-store credentials matched. The only difference was the old `PATRON_OCR_CMD`, which the new Compose definition explicitly replaces with the mounted public relay. No private values or fingerprints were emitted.
- Verified that backend UID 1100 with supplementary group 100 can read the retained OCR token and unchanged MCP baseline, and OCR UID 1000 with group 100 can read its private converter, credentials and token.
- Confirmed existing PostgreSQL and MinIO durable markers on the NAS. Image-declared volume inspection found MinIO's `/data` declaration already covered by an explicit mount; the fifteen infrastructure images did not reveal an additional anonymous-volume requirement.
- Selected a temporary, reproducible deployment operator containing Node, Docker CLI/Compose and flock. It will be published with the completed image pair and used only for lifecycle commands, avoiding unverified host-tooling prerequisites. The client must support the NAS's Docker API 1.43.
- A fresh Windows A520 preflight reported official Patron 1.4.0 ready, compatible overlay, active updater hook, healthy backend, enabled vector/OCR features and reachable shared OCR service. No Windows settings were changed.

## 2026-11-29 05:25 CET — Consolidated lifecycle accepted for publication

Status: reviewed implementation and native preflight complete; registry publication and live cutover remain pending.

- Closed all seven initial recreation findings and both follow-up findings. The exact recipe, pair tag and operator digest are rechecked under the shared lock; a publication race requests a fresh operator selection.
- Added the pinned temporary operator, Docker-only launcher and automatic exact-recipe runner loading. Native NAS checks passed Docker API 1.43 negotiation, Compose 2.33.0 configuration of all seventeen services, private Free LLM manifest parsing, controlled-environment precedence and missing-essential-variable rejection.
- Kept application ownership/modes unchanged. The operator has a read-only root filesystem, only the exact project root and daemon socket mounted, all capabilities dropped except `DAC_READ_SEARCH`; a native probe proved read access to retained private state without write access or content changes.
- Added resumable three-artifact publication. Interrupted uploads retain verified immutable roles, build/upload only missing roles and publish the completed state after matching provenance and overlay reports. A degraded read of a complete existing set fails without replacing its immutable tags.
- Root verification passed all 71 tests covering the changed Docker publication, reconciliation and deployment scope. An exact-value scan of 124 public files against five retained private values found no matches. The new cached-fixture live acceptance script passed syntax validation; it has not yet been run against the consolidated stack.
- Independent review accepted the implementation for publication and cutover, with actual registry and post-recreation application acceptance still required. No Gemini embedding implementation was added.

## 2026-11-29 05:26 CET — Reproducible stack recipe published

Status: image build in progress; the original seventeen application services remain running.

- Published the complete nineteen-file changeset in `e0f4df178643a3537d32688cf12dc6b9232bcc42`, including the deployment operator, lifecycle, publication recovery, scoped acceptance script and incremental records.
- GitHub Actions run `46224734184` started from that exact commit; its update-isolation gate passed. Actual image publication and completed-manifest verification remain required before cutover.
- Prepared exact-byte copies of the already cached synthetic OCR fixtures for post-cutover Docker and Windows checks. No OCR request or Gemini embedding inference was made during this preparation.

## 2026-11-29 05:34 CET — First registry run exposed an image-store representation difference

Status: narrow repair accepted; a new real CI run is required before cutover.

- CI run `46224734184` built and uploaded all three images, then correctly withheld the completed manifest after operator verification failed. Neither the moving application aliases nor the live services were advanced by that failed publication.
- The failing comparison assumed Docker image inspection always uses the config digest as `Id`. The CI containerd image store uses a manifest-backed identity; the NAS classic image store uses the config digest. The repaired check validates the appropriate representation against the repository-bound registry manifest and preserves the actual registry config digest in the published operator reference.
- The regression fixture uses the distinct manifest/config digests observed in that failed CI log. Root reran all eighteen publication tests successfully; independent review also accepted the focused repair. No existing immutable tag was overwritten, and no application data was moved.

## 2026-11-29 05:44 CET — Completed registry publication; PostgreSQL update gap identified

Status: the corrected completed release is accepted for consolidation; a newly identified database-update requirement is being implemented separately.

- CI run `46225398694` succeeded from recipe `7f984ee6da0a6cc1883e89f2b52a0de37bb3be6c`. The completed manifest publishes matching backend/frontend/operator artifacts for pair `sha-8b1e1fc0c5fea0d8fc22`, with all nine overlays complete. The database source revision remains `66055857db5316735c7e970daa75e24ed50a1104`.
- Inspected upstream PostgreSQL migration code: it plans SQL and marks completion separately; it does not automatically execute DDL on Docker startup. Windows SQLite does execute its migrations. Added this concrete gap to the implementation plan and qualified the earlier hardgate report instead of treating image health as schema-update proof.
- Read the current ledger through authenticated application infrastructure and compared exact official source files: 24 migrations, 24 matching full-file checksums, no pending migrations and no drift. Consolidation at the current revision therefore needs no schema change.
- Native PostgreSQL tests used only temporary tables and explicit rollback. Dynamic execution accepted multi-statement DDL and nested DO blocks; transaction control was rejected with SQLSTATE `0A000`. Disabling psql's pager resolved the earlier attached-session diagnostic hangs.
- Selected an exact-release external migration stage with atomic UP SQL plus ledger writes, serialized application-writer quiescence and truthful forward recovery after a committed schema change. No Gemini embedding implementation or request was introduced.

## 2026-11-29 05:47 CET — State relocation verified; consolidated startup begun

Status: the old seventeen services are stopped; the new project is being started through its published lifecycle.

- Stopped only the scoped application and its dependencies. PostgreSQL exited cleanly with code 0 at `04:44:18Z`.
- Completed all eight state transfers at `04:46:25Z`. Each source/target digest matched over file contents, UID/GID, mode and modification time, including SQLite WAL/SHM siblings, model cache, PostgreSQL files, MinIO and both overlay workers' durable state.
- Removed the bounded transfer helpers after successful verification. The old data sources remain only until new-service acceptance and will then be retired; no backup archive was created.
- Preserved the exact six-entry MCP baseline and confirmed that no operator configuration file existed to transfer. Began the actual `stack.sh up` operation using the accepted completed release and immutable deployment operator.

## 2026-11-29 06:04 CET — Unified stack running; PostgreSQL gate accepted for publication

Status: seventeen consolidated services are healthy; full application acceptance and automatic rollout of the new PostgreSQL gate remain in progress.

- The actual installed lifecycle completed with exit 0 at `04:52:17Z`; all seventeen image/health/mount checks passed. PostgreSQL retained system identifier `7708661939235262499`, and its new native stdin executor verified all 24 migration records with no pending SQL.
- Recreated WUD with only its Patron project and scoped state mount changed. Its saved private env-file contract and unrelated policy are retained. The new scoped lock is shared by the lifecycle and controller during acceptance.
- Windows A520 reused the shared cached three-page OCR result after consolidation; page codes, backend health, official 1.4.0 readiness, overlay compatibility and active updater hook passed. A separate authenticated OmniRoute catalog request returned HTTP 200.
- Added exact-upstream UP SQL/full-file checksums and a module hash to completed publication, with a matching backend catalog label. Both WUD and whole-project lifecycle validate history and identity before applying an atomic migration/ledger transaction.
- Independent native PostgreSQL 17 tests passed exact upstream migration 011 namespace placement, nested/multi-statement SQL, no-op reruns, wrong identity/history rejection and rollback of DDL plus ledger on a later failure. The separate fixture database was removed and confirmed absent.
- Closed review findings in crash recovery: committed/unknown schema changes retain forward-only recovery across further crashes/retries; confirmed uncommitted transactions restore only unchanged previously running writer IDs. Root ran all 97 scoped CI tests successfully; Bash syntax and whitespace checks passed. An exact-value scan of all twenty changed public files against five retained private values found no matches.
- Public HTTP acceptance encountered Cloudflare Access login and did not receive an authenticated browser session. The corrected verifier uses the normal authenticated private gateway and native current-version storage reference, records public URL shape separately and does not claim an authenticated public-edge download. No Access policy was changed. An automatic tool review temporarily rejected an unstarted helper as having an unknown command; reading its exact command/path/hash guards established the bounded scope and the same session was then permitted.

## 2026-11-29 06:15 CET — Schema gate published; native application checks isolate Business routing

Status: the consolidated stack is serving the application; the natural WUD rollout and a real Business-path failure are still being verified.

- Published recipe `cf1b33341f7a36b79ef6b27bc18023e1adfb7a13`. [CI 46227572563](https://github.com/elconcept/patron-build/actions/runs/46227572563) succeeded and published pair `sha-21a007717e641a3f3f96` at `05:11:45.484Z`. Independently matched its complete PostgreSQL catalog to the pinned official Git blobs and verified the published migration-module and reconciler hashes.
- Released the consolidation maintenance lock at `05:13:12Z` and removed its helper. The retained WUD timer is 900,000 ms; no manual reconcile or controller restart is being used to substitute for the automatic-update acceptance condition.
- Removed the seventeen stopped superseded containers, five old Portainer stack definitions and four unused named volumes through their native APIs. Old bind-source directories remain inactive pending final filesystem cleanup; they are not claimed removed.
- In one authenticated application session, cached PDF and PNG ingestion returned HTTP 201, native MinIO byte equality passed, PDF page markers and three retrieval chunks survived, and local E5 vectors remained 384-dimensional. Scoped vector retrieval passed. The Free LLM returned the exact requested marker, and audit validation returned `ok` with zero findings. The test deleted its own documents/chats and revoked its session.
- The same session reproduced an actual Business failure: HTTP 200 with only chat ID, citations and stream completion, without answer text or a document-read event. The request already attaches files in the native `messages[0].files` field. Investigation now isolates the configured Responses API/provider stream; successful storage and retrieval checks are not being presented as a successful Business conversation.
- No Gemini adapter, embedding request, model change or reindex was introduced.

## 2026-11-29 06:29 CET — Natural schema-aware rollout passed; Responses error repair prepared

Status: automatic Docker A-to-B deployment is verified; whole-project recreation and Business routing repair continue.

- The installed WUD timer, without a manual reconcile or controller restart, advanced `sha-8b1e1fc0c5fea0d8fc22` to `sha-21a007717e641a3f3f96`. Its journal recorded `complete / updated` at `05:27:22.536Z`, all overlays complete, PostgreSQL `applied:0`, both replacement services healthy and no cleanup pending. The current official ledger required no DDL; isolated transaction and failure tests establish the migration behavior separately.
- Started the authoritative installed `stack.sh recreate` to verify that a whole-project recreation resolves the same current completed release and retains state after the automatic update.
- Reproduced the empty-success protocol defect using OmniRoute's public Responses error frame: HTTP 200 followed by `type:error` resolved to empty text and `stopReason:complete` in the old adapter. Added a separate contextual hunk to the existing optional provider overlay that throws a static diagnostic outside the JSON parse catch. It adds no automatic retry and exposes no provider-body detail.
- The four focused continuation/protocol tests passed against both exact-source TypeScript and freshly compiled JavaScript. Independent pristine and prior configured module hashes matched the existing Windows recipe. The new Windows recipe `58245a480cb9835f` applies identically to pristine, previously overlaid and already repaired modules; the portable Windows suite passed 26 tests with two Windows-only tests skipped.
- Native OmniRoute connection tests distinguished the existing Business slots: one passed upstream validation; the second returned upstream authentication failure and `requiresReauth:true`. The scoped repair will exclude only the unusable slot from the Business route, retaining the valid Business connection and capability-appropriate Web fallback. Credential rotation and a fake tool-capable Web route are not part of this repair.
- Updated the MCP guide with the actual durable NAS configuration path and an stdio example using its existing persistent mount. Clarified that Gemini's documented free tier applies to the standard synchronous service, not asynchronous Batch. Gemini remains research-only.

## 2026-11-29 06:30 CET — Windows watcher applied the new protocol overlay

Status: native Windows repair verified; Docker publication of the same protocol repair and Business inference acceptance remain pending.

- Atomically published external recipe `58245a480cb9835f` on A520 after preflighting its one changed compiled module. The already installed watcher noticed the revision, repaired and relaunched official Patron 1.4.0 in 20.88 seconds, without another installer run or manual application-file replacement.
- At `05:29:14.602Z`, the actual runtime was ready, compatible and healthy with the official updater hook active and a fresh update-feed check. Private configuration, official feed and database file identity were preserved.
- The actual newly installed adapter rejected a synthetic HTTP-200 authentication-error SSE frame with the static diagnostic. Its nested provider-detail marker was suppressed, no tool executed and all requests were intercepted in the test process; the check made zero provider network calls. The temporary native verifier removed itself.
- An exact-value scan of the eleven changed public files against the four retained Azure/OCR/gateway values found no matches. The earlier broader secret scan remains recorded at its own milestone.

