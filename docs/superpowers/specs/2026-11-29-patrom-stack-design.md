# DS1821+ consolidated Patron deployment

## Intent and authorization

Consolidate the existing test deployment into one directory named exactly `patrom-stack` under the DS1821+ Docker share, and one reproducible Compose/Portainer project containing Patron, its overlay services, Supabase and MinIO. The operator requested autonomous implementation and an incremental `CHANGELOG.md`; prior no-backup/no-repeated-confirmation authorization remains applicable. The upstream-update hardgate is binding.

Gemini embedding is a separate research-only workstream. No embedding adapter, provider call, credential configuration, model switch or Gemini reindex is authorized without a later explicit approval.

## Verified starting state

The deployment is already on DS1821+, Portainer environment 3, Docker 24.0.2 / API 1.43. This is same-host consolidation, not a cross-host transfer.

- Patron uses `/volume2/docker/patron` for data, model cache and its Caddy configuration.
- Supabase uses `/volume2/docker/supabase/volumes` plus two named volumes for custom PostgreSQL configuration and Deno cache.
- MinIO data is under `/volume2/docker/minio/data`.
- Azure OCR and free-pool refresh each have a separate Portainer stack and named runtime/state volume.
- The combined application scope is 17 services: three Patron/Caddy services, eleven Supabase services, MinIO, the OCR service and the free-pool refresher.
- Shared OmniRoute, GPT Web Gateway, WUD and Cloudflare Tunnel remain external dependencies; unrelated services and update policies are outside this change.
- Docker's `/home/patron/.patron` is not currently persistent. It contains MCP operator configuration and the drift baseline, so container replacement can repeat first-load scans.

## Selected architecture

Use one `patrom-stack` Compose project and the verified root `/volume2/docker/patrom-stack` (DSM FileStation: `/docker/patrom-stack`). The public repository supplies a parameterized deployment recipe and a single operational entry point. Private environment/configuration and the supplied Azure skill remain on the host and are never included in the public recipe or image context.

Expected root layout:

```text
patrom-stack/
  compose.yaml
  .env
  patron/       application data, model cache, Caddy config, MCP state
  overlay/      public runtime modules, private ADI files, OCR cache/ledger,
                free-pool refresh state and application updater state
  supabase/     PostgreSQL, SQL/configuration, functions/storage and Deno cache
  minio/        object data
```

The exact private materialization and storage migration commands follow the verified host/API capabilities. All service-owned persistent mounts must resolve inside this root; Docker's own image storage and shared infrastructure remain outside it.

### One overlay package

ADI is the selected engine inside the OCR component of a single Patron overlay package. Windows integration, Docker build/update integration, OCR and free-pool policy remain explicit modules of that package. The separate OCR and free-pool Portainer projects are retired after their services are incorporated into the unified project.

Keep Python OCR and Node policy refresh as separate services in the same Compose project. Their dependencies, restart behavior and resource limits differ; merging interpreters and unrelated work into one process would add coupling without improving the update boundary. The public package index identifies their entry points and private-input contracts. This is one orchestrated package with internal modules.

### Reproducible startup and updates

Cold recreation must resolve a completed Patron pair manifest and pin both image digests together. Two unrelated pulls of moving tags are insufficient. Materialize required configuration and directories, then use one Compose project to start dependencies and the application with health checks.

The authoritative `up`/`recreate` entry point resolves the current completed manifest before every recreation. An older saved Compose output must never silently restore pair A after WUD deployed pair B. The project may be externally managed and visible in Portainer; a stale Portainer GUI redeploy is not an alternative lifecycle. The command and WUD share the same kernel-held lock and journal directory under `overlay/update-state`.

Preserve the existing upstream source/build pipeline, official Windows updater, contextual overlay behavior and completed-pair rollout. Update only the Patron scope in the shared WUD configuration. Serialize migration against that scoped reconciler. Retain runtime provider keys, URLs, authentication configuration, database contents, object data, OCR cache/page ledger and local embedding model.

The automatic-update boundary also includes official PostgreSQL schema migrations. Upstream's PostgreSQL runner currently prints SQL for manual application; unlike Windows SQLite, replacing a Docker backend does not migrate its database. The external deployment overlay must bind an UP-only migration catalog to the exact upstream revision and completed pair, verify historical full-file checksums, and apply pending DDL together with its ledger entries in one serialized transaction. Retain the actual database identity and record migration intent durably. A committed schema change followed by unhealthy new application containers requires forward recovery; reverting images alone is not a schema rollback. Unknown or non-transactional migration contracts must produce a visible blocked update, without claiming completion or executing DOWN SQL.

The current local multilingual E5-small embedder remains active at dimension 384. OCR remains the shared Azure ADI service, with the existing URL available to Windows unless a tested equivalent routing endpoint is introduced.

Private file availability is an explicit cold-start requirement. Retain the native Supabase `stack.env`, Patron backend/frontend environment files, MinIO environment file, ADI converter/credentials/token and free-pool management configuration. Their existence is not proof that an older host file matches the current effective service configuration: compare required configuration without emitting values and verify actual authentication before retiring its former source. File-based OCR startup must consume retained private inputs without requiring the old encoded environment payload, and must execute public code from the selected release rather than stale copies in the cache.

### MCP state

Persist the whole native MCP home at `/home/patron/.patron`, owned by UID 1100. This supports the operator JSON, baseline, native atomic replacements and review state without source changes. Preserve existing baseline content and policy decisions. Do not approve the currently reviewed `eu-sparql` connector or suppress its findings as part of filesystem consolidation.

## Alternatives considered

1. Keep separate stacks and merely group their directories: less orchestration work, but it fails the requested single reproducible project boundary.
2. Merge all overlay jobs into one container/process: fewer service names, but combines Python/Node dependencies and unrelated failure domains without improving upstream compatibility.
3. **Selected:** one root, one project, one overlay package with explicit services and platform modules. This meets the requested lifecycle and retains the proven update contracts.

These implementation choices are the maintainer's decisions under the operator's authorization, not new user requirements.

## Completion criteria

- One running `patrom-stack` project contains all 17 scoped services; no duplicate old application projects remain active.
- All scoped persistent application/configuration/cache mounts are under the new root.
- The saved project can be reconstructed from the public recipe plus the retained private inputs using its documented entry point.
- Patron routes, login/authentication, audit, MCP status, OCR, local retrieval and Business/Free LLM behavior work after replacement/restart.
- The updater is configured for the new project and independently reports the current matched pair; the next pair remains automatically eligible.
- MCP operator/baseline state survives a controlled container replacement without unintended approval or baseline reset; preserve the six existing baseline fingerprints and the reviewed status of `eu-sparql`.
- Recreate after the old application projects are retired verifies the same PostgreSQL identity, local SQLite state including WAL/SHM siblings, authentication and a signed MinIO read using the original public host/path.
- A pair-A → automatic-pair-B → authoritative-recreate check retains pair B, and missing manifest/private inputs fail before stopping working services.
- Existing Windows service connectivity remains functional.
- Temporary migration artifacts and superseded empty locations are removed, with no backups created.
- `CHANGELOG.md` records inspection, design, implementation and actual verification incrementally. Research findings explicitly remain unimplemented where approval is required.

## Operational boundaries

Use only authorized APIs and files. Preserve private values without emitting them. Do not defeat tool redaction, enable credential exposure, retry refused host-file operations through an indirect path, or broaden access to unrelated host directories. If an access boundary blocks the exact requested result, finish the concrete recipe and all permitted work, and report the specific remaining operation and reason.

Unknown future upstream builds or layouts may still fail. Optional-overlay drift must remain visible and must not replace a newer release with frozen old application modules.
