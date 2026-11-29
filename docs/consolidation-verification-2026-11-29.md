# DS1821+ `patrom-stack` consolidation — verification record

## Status and scope

**In progress.** The consolidated project has started successfully and all seventeen services passed image, health and mount validation. Windows connectivity, retained storage, local retrieval, Free LLM and audit passed their checks. The Business path needs an upstream account-routing repair and explicit handling of gateway stream errors. The schema-aware release passed its natural automatic rollout; subsequent whole-project recreation is in progress. Superseded containers, stack definitions and named volumes have been removed; inactive old bind directories still await final filesystem cleanup.

All user-facing times in the changelog use Europe/Warsaw (CET). Exact machine timestamps below use UTC. No Gemini embedding implementation or inference is part of this work; multilingual E5-small at 384 dimensions remains selected.

The deployment was already on DS1821+, Portainer environment 3. This is consolidation on that NAS, not a move from another NAS. The target is exactly `/volume2/docker/patrom-stack` (`/docker/patrom-stack` in DSM), one project with seventeen services: Patron backend/frontend/Caddy, eleven Supabase services, MinIO, OCR and the free-pool worker. Shared OmniRoute, GPT Web Gateway, WUD and Cloudflare Tunnel remain external infrastructure.

## Published release and native admission

- Recipe: `7f984ee6da0a6cc1883e89f2b52a0de37bb3be6c`.
- Official Patron revision: `66055857db5316735c7e970daa75e24ed50a1104`.
- Pair: `sha-8b1e1fc0c5fea0d8fc22`; nine overlays reported complete.
- [CI 46225398694](https://github.com/elconcept/patron-build/actions/runs/46225398694) completed successfully at `2026-11-29T04:40:21Z`; completed manifest published at `04:40:07.615Z`.

| Artifact | Immutable registry digest |
| --- | --- |
| Backend | `sha256:07c4ddbb5ae32e9d4f42e304fa81cd1631aa2c8d92af7b869a902766b82de618` |
| Frontend | `sha256:8e3ee461faa22b269c7b5f100f1652139f79534b0bec7f95157e98c4cd765828` |
| Deployment operator | `sha256:26df663fc7d51f00216153b036e3332e64c24326d598659721d4d22f906c526d` |

Native preflight on Docker 24.0.2 / API 1.43 passed with Node 22.23.5, Docker CLI 27.5.1 and Compose 2.33.0. The rendered configuration contains all seventeen services. Controlled environment precedence, required private values, Free LLM JSON parsing and exact service-user read permissions passed. The temporary operator's `DAC_READ_SEARCH` capability allows inspection of retained private state without DAC write override; its root filesystem is read-only and only the selected project root and daemon socket are mounted.

The earlier [CI 46224734184](https://github.com/elconcept/patron-build/actions/runs/46224734184) uploaded artifacts but withheld completed publication because its operator verification assumed the classic Docker image-store identity. The corrected check supports the CI containerd representation and the NAS classic representation while retaining repository-bound manifest/config verification. The failed publication did not advance the live services.

## Private configuration and retained-state baseline

Sixty effective configuration comparisons covered backend, frontend, Supabase Studio, PostgreSQL and MinIO. Fifty-nine matched staged host values; the sole intended difference is the OCR command replaced explicitly by the new Compose environment. The equality procedure emitted no private values or fingerprints.

The original private Azure converter/credentials, OCR token and Free LLM management settings are retained under the new root. They are absent from public sources and images. One public overlay package indexes the Windows, Docker, OCR and free-pool components. ADI is the selected OCR engine within that package; Python OCR and Node policy refresh remain separate processes in the single project.

| Retained property | Before cutover |
| --- | --- |
| PostgreSQL system identifier | `7708661939235262499` |
| Official migration history | 24 matching IDs, names and full-file SHA-256 checksums; zero pending or drift |
| Application documents | 0, read through authenticated Supabase API |
| Local retrieval | 0 chunks, 0 vectors; E5-small model, dimension 384 |
| MinIO format SHA-256 | `adc6c7253dd684c86f3483e8b0e24bbbe7595b6e68876ddaf198bbaa798006d4` |
| Shared OCR | 2 complete cached jobs, 4 reserved pages; cached output hashes verified |
| MCP baseline SHA-256 | `f952b88269592daee058b530efe90e1891b6e2e1e2c069ddd2b2166c4da583aa` |
| MCP baseline entries | `saos`, `nsa`, `isap`, `krs`, `eu-compliance`, `eureka` |
| MCP operator file | Absent before cutover; no connector approval invented |

All seventeen original services were stopped in scope. PostgreSQL exited cleanly with code 0 at `04:44:18Z`. All eight bounded transfers completed at `04:46:25Z`: Patron data/cache, Supabase bind/config/Deno state, MinIO data, OCR state and free-pool state. Every source/target digest matched over content, ownership, modes and modification times. The helpers were removed after verification. At `05:08Z`, native APIs removed the seventeen stopped old containers, five superseded Portainer stack definitions and four unused named volumes. The old bind-source directories are inactive but remain pending final filesystem cleanup.

## Automatic schema updates: additional hardgate

The exact upstream PostgreSQL runner prints pending SQL and separately marks its application. The old Docker updater did not run those migrations; application health alone therefore did not prove readiness for a future schema-changing release. The earlier [hardgate report](update-hardgate-verification-2026-11-29.md) now carries an additive qualification. Windows SQLite already runs its upstream migrations automatically.

Native PostgreSQL protocol tests used temporary tables and explicit rollback. Multi-statement dynamic DDL and nested DO blocks succeeded. Dynamic transaction control was rejected with SQLSTATE `0A000`. The new external update stage is bound to the completed release's exact official SQL and full-file checksums, with an atomic UP/ledger transaction and durable forward recovery after committed schema changes. Integration, independent review, publication and end-to-end automatic rollout have passed; final recreation remains pending.

[CI 46227572563](https://github.com/elconcept/patron-build/actions/runs/46227572563) succeeded for recipe `cf1b33341f7a36b79ef6b27bc18023e1adfb7a13`, publishing pair `sha-21a007717e641a3f3f96` at `05:11:45.484Z`. Its 24-file PostgreSQL catalog matches the exact official source revision; its catalog hash is `9635ba73de778bcee13e562ca02b8781eb7ec3e4a7692050c6362921ce70830b`. The published migration module hash is `e6cdd592e7e8dd9d6dd6e324ffb50fb0ccf57c12f3abc50784c3dd98238be63e`. Root verification passed all 97 scoped Docker/deployment tests, and independent review accepted the corrected crash-recovery paths.

On the new retained database, the actual WUD Node runtime and Docker API 1.43 stdin/hijack transport executed the new module successfully: 24 matching migrations, `pending:[]`, `applied:0`, database identity `7708661939235262499:5`, exec exit 0. This pins identity per migration operation and recovery; it is not permanent enrollment preventing a deliberate fresh homelab database.

Independent native PostgreSQL 17 tests used a separate temporary database. The exact current upstream migration 011 created `public.installed_skills`, never `pg_catalog.installed_skills`; a second fixture exercised unqualified DDL and nested DO. Replanning and no-change application passed. A wrong database identity, historical checksum drift and history gap were rejected. An error in the second pending migration rolled back the earlier migration's DDL and ledger row. The fixture database was dropped and its absence confirmed. No application schema or ledger was changed by that fixture.

## First live startup and Windows acceptance

The installed `stack.sh up` completed with exit 0 at `04:52:17Z`, selecting the expected completed pair and operator. All seventeen services passed final health, image and persistent-mount inspection. The temporary operator removed itself and its caller was removed. The replaced backend retained the exact MCP baseline bytes, UID/GID 1100 and mode 0600.

WUD was recreated with only its Patron project scope and scoped state bind changed. Its native saved environment remains empty and its original private env-file contract is retained. The bounded helper released the shared new kernel lock at `05:13:12Z` and was removed. Its existing 900,000 ms timer began the natural cycle at approximately `05:23:36.831Z`, without a manual reconcile or controller restart. After both immutable image pulls and checks, the journal entered `prepared` at `05:26:22.278Z` and `complete / updated` at `05:27:22.536Z`: pair `sha-21a007717e641a3f3f96`, overlays complete, PostgreSQL `applied:0 / recovered:false`, both replacement containers healthy and `cleanupPending:[]`. The pre-recreation snapshot had all seventeen services healthy.

At `04:52:44.368Z`, A520 reported official Patron 1.4.0 `ready`, compatible overlay, active updater hook and a healthy backend. Its installed OCR relay reached the consolidated NAS service, reused the cached three-page ADI result and retained all page codes. Temporary Windows verifier inputs and script were removed.

At `05:29:14.602Z`, A520 also completed the new Responses error-overlay upgrade through its existing watcher. The external recipe changed from `114b1ba1cd63dfe6` to `58245a480cb9835f`; exactly one backend module changed. The watcher performed the repair/relaunch in 20.88 seconds. The actual application was ready, compatible and healthy, with an active updater hook and fresh official-feed check. Private configuration, feed hash and database identity matched their pre-upgrade values. A synthetic error frame against the installed adapter produced the static failure diagnostic, suppressed its detail marker and executed no tools or provider network requests. The temporary verifier removed itself.

The first public HTTP acceptance attempt reached Cloudflare Access sign-in before creating any document/chat; its temporary application session was revoked. The available cloud browser had no authenticated tab. The application test therefore uses its normal authenticated private gateway and native private storage interface. It verifies generated public signed-URL host/path/signature metadata separately; **successful authenticated traversal of the public Cloudflare Access edge is not claimed**. Access policy and credentials were not changed, and public URLs were not rewritten to make that test appear successful.

## Application acceptance so far

An authenticated session through `http://gateway:3000/backend` ingested the already cached synthetic PDF and PNG with HTTP 201. Native current-version MinIO downloads matched their exact source bytes. The PDF retained all three page markers and produced three indexed chunks; the PNG produced one. Stored vectors were 1,536 bytes each (384 float32 values), and PDF vector-only retrieval passed. No Gemini inference was involved.

The Free LLM produced the exact requested marker. Audit validation returned `ok`, zero findings and 613 rows at that observation. Its `guardKnown:false` is the upstream PostgreSQL API behavior: `readGuardThreshold` returns `null` outside SQLite because that PostgREST path cannot inspect the native index threshold. It does not indicate a lost file during relocation. These are bounded test results, not a claim that the public Cloudflare edge was authenticated.

The Business model was present in the configured catalog, but its chat returned HTTP 200 and only 146 bytes of SSE containing chat ID, citations and completion. It emitted neither answer text nor a document-read event. The attachment was already in the upstream-supported `messages[0].files` field; moving that field is not a repair. The configured Responses provider stream is being investigated. Two synthetic chats and two documents were deleted with HTTP 204, their associated chunks were absent and the temporary session was revoked.

Further isolation found a real protocol defect: OmniRoute can return a delayed provider failure as a typed `error` event after its HTTP 200 keepalive stream has started. The old Patron adapter ignores that event. The exact public gateway frame reproduced `fullText:"" / stopReason:"complete"` in the compiled adapter; the repaired optional overlay throws a static error without replaying requests or exposing provider details. Source and compiled continuation/protocol tests passed. This corrects failure reporting, not provider availability.

Native gateway tests also identified one valid configured Business Codex slot and one slot with upstream 401 / `requiresReauth:true`. Repair of the scoped combo/key eligibility is in progress. A test reporting a slot as active or having a future expiry is not treated as proof of working inference; the final application document read still must pass.

## Acceptance and cleanup to record

- New services, exact persistent mount coverage, data identities and authentication.
- Actual cached PDF/PNG ingestion, native MinIO byte equality plus public URL metadata, 384-dimensional vectors, scoped vector retrieval and Business document reads.
- Free LLM routing, audit validation, live MCP metadata and baseline preservation.
- Windows updater readiness and authenticated reuse of the shared cached OCR result.
- New WUD project/state scope, automatic pair advancement, and authoritative recreation retaining that current pair.
- Isolated PostgreSQL migration integration tests and current-ledger idempotence.
- Retirement of old application projects/containers/data sources and removal of owned temporary resources, without backups.

Operational entry points and retained private prerequisites are documented in the [stack guide](../deployment/patrom-stack/README.md). User-facing explanations are in the [MCP guide](mcp-decisions-and-servers.md) and the separate [research-only Gemini analysis](research/2026-11-29-gemini-embedding-overlay.md).
