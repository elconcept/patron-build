# One reproducible `patrom-stack` lifecycle

This recipe consolidates Patron, Caddy, eleven Supabase services, MinIO, the
Python OCR engine into one Compose project with sixteen active services and one
persistent root named exactly `patrom-stack`. The seventeenth service, the
legacy Node free-pool worker, is retained behind the `legacy-free-pool` profile
with `restart: "no"` for an explicit operator rollback only.
Shared OmniRoute, GPT Web Gateway, Cloudflare Tunnel and WUD remain external.

Native OmniRoute Auto routing replaces the old worker. That worker rewrites
both retained OpenRouter key policies on startup and every six hours, including
`allowAutoCombos: false`. Before enabling the native Auto catalog on an existing
installation, stop its `free-pool` container and disable its restart policy;
retain its private inputs and state. Standard `up`, `recreate` and `restart`
operations explicitly select the sixteen active services and cannot reactivate
the worker through an inherited `COMPOSE_PROFILES`. Do not enable the legacy
profile while these keys use native Auto routes.

The operational entry point is **`stack.sh`**, installed in that root together
with its small WUD broker. The project is managed by this entry point and may
appear as an external Compose project in Portainer. Do not use a saved Portainer
editor or raw `docker compose up` as another lifecycle: its image selection may
predate an automatic WUD update.

## Completed release and automatic runner refresh

`up`, `recreate` and `restart` resolve the current completed pair from the recipe
repository's `automation-state` branch. The temporary operator is a third
immutable artifact in that same publication. Its registry digest, image config,
Linux/amd64 platform, role, recipe revision and pair label are verified before
execution. A missing operator is an error; no moving tag is guessed.

The operator obtains the runner, Compose template, infrastructure image lock,
package index and runtime files from the selected manifest's exact recipe
revision. The runner is downloaded under the shared kernel lock and receives
the selected manifest, preventing a newer template from being combined with an
older runner. If a new completed release appears between operator selection and
startup, the exact selected recipe, pair tag and operator digest are compared;
it exits before mutations and the broker resolves again (at most three
attempts). An unavailable release fails; an older saved manifest is never a
fallback. The stable bootstrap protocol is version 1 and future runners must
retain that small entry contract. Runner and installed launcher files refresh
automatically.

Both Patron images use immutable digests and must match the same pair, upstream
revision and role. Infrastructure images are also pinned by registry digest and
checked against their known Linux/amd64 config IDs. MinIO is an explicitly
frozen import of the existing official runtime; this does not claim automatic
MinIO upstream updates.

The existing Patron pipeline and WUD reconciler continue automatic upstream
application updates: disposable upstream builds, transactional optional
overlays, explicit compatibility reports and completed-pair publication. The
new lifecycle does not pin those builds to a permanent upstream revision. If
WUD advances A to B, a later `recreate` resolves B and cannot replay A from an old
Compose file.

OCR and free-pool runtime modules are staged at:

```text
overlay/releases/<recipe-revision>/
  overlay/docker/postgres.mjs
  overlay/ocr/{start.py,service.py,requirements.txt,relay.cjs}
  scripts/refresh-gateway-free-pool.cjs
```

Services mount this public release read-only at `/opt/patron-overlay`.
`deployment-lock.json` records the runtime revision and file hashes. A
backend/frontend-only WUD update preserves the mounted worker release; it does
not silently replace those worker processes. The whole-project lifecycle
applies the current package. Application compatibility and actual worker
revision remain separate facts.

## PostgreSQL release gate

The completed manifest carries the ordered upstream PostgreSQL migration
catalog, its checksum, and the exact recipe module path and checksum. The
runner verifies that module before importing it, validates the catalog, and
requires the backend image's PostgreSQL catalog label to agree with the
manifest. An image and a different schema catalog cannot be combined.

After image verification, Compose starts and waits for only the retained
PostgreSQL service. The native Docker executor checks the unique healthy
database in this project, its cluster/database identity and migration history.
An already matching history performs no DDL and does not stop Patron writers.
Pending migrations first create a durable `overlay/update-state/schema.json`
intent, then stop the Patron gateway, frontend and backend before transactional
DDL. The application starts only after that gate succeeds.

`recreate` and `restart` replace PostgreSQL in the first stage. The subsequent
forced stage explicitly recreates the other fifteen active services with `--no-deps`,
keeping the verified database container stable until final acceptance. After
all image, mount and health checks pass, the gate rechecks the database and
clears its intent. Failed application availability after a committed or unknown
DDL result stops both prior and replacement Patron writers and retains the
intent for forward recovery. It never restores older application images over a
schema that may already have advanced.

If the database proves that a failed transaction committed no changes and no
new application creation has begun, the runner may restore only the exact
writer containers that were running before quiescence. It validates their
project, service, full ID, name and image before restarting and confirms their
availability. An initially cold project has nothing to restore. A committed or
unknown outcome, including an inherited WUD forward-recovery marker, forbids
that restoration. Restoration failure is reported explicitly.

## Retained private inputs and data

Private values are never recovered, printed, fabricated or rewritten by this
recipe. Initial migration retains authorized inputs opaquely and verifies their
provenance and connection behavior. An old environment file's presence alone
does not establish equality with the running configuration.

| Path below the root | Contract |
|---|---|
| `.env` | Deployment flags from `deployment.env.example`; existing OCR LAN address is explicit |
| `deployment-daemon.json` | Public enrollment of the exact local engine ID, name, Docker root and project root |
| `patron/backend.env`, `patron/frontend.env` | Existing private application settings |
| `patron/Caddyfile` | Existing public/auth/backend/object routing |
| `patron/data` | Existing SQLite retrieval index and application state |
| `patron/model-cache` | Existing local multilingual E5-small cache, dimension 384 |
| `patron/mcp-state` | Entire `/home/patron/.patron`, including operator and drift-baseline files |
| `supabase/stack.env` | Existing private Compose substitution input |
| `supabase/volumes` | PostgreSQL data, init SQL, Envoy/pooler configuration, storage, functions and snippets |
| `supabase/db-config`, `supabase/deno-cache` | Former named-volume contents |
| `minio/.env`, `minio/data` | Existing MinIO configuration and objects |
| `overlay/private/ocr/skill/scripts/adi_convert.py` | Supplied private OCR converter |
| `overlay/private/ocr/skill/scripts/azure_credentials.py` | Existing Azure configuration; OCR service only |
| `overlay/private/ocr/ocr-token` | Existing shared relay token, read-only in OCR and backend |
| `overlay/private/free-pool.env` | Existing gateway origin and authorized management authentication |
| `overlay/ocr-state` | Former `/tmp` volume with `patron-adi` dependency cache, OCR cache and page ledger |
| `overlay/free-pool-state` | Former `/tmp` volume with `patron-free-pool/manifest.json` and status |
| `overlay/update-state` | Scoped WUD journal, PostgreSQL forward-recovery intent and shared kernel lock |

Every persistent bind and environment-file path stays inside this root.
Symlinks are rejected. `create_host_path: false` prevents implicit empty data
mount creation. Validation distinguishes files and directories, checks Patron
and OCR SQLite headers, PostgreSQL `PG_VERSION` and `global/pg_control`, and
MinIO `.minio.sys/format.json`. These markers were confirmed in the source
deployment. Empty directories cannot satisfy the retained-data gate. Markers
establish store presence, not complete integrity or authentication; live
migration acceptance verifies those separately.

Pulled images cannot declare uncovered anonymous volumes. After creation the
runner checks the exact images and actual mounts of all sixteen active containers,
including unexpected named/anonymous volumes and missing retained binds.

Backend UID 1100 and overlay worker UID/GID 1000 must have their actual writable
state and readable private inputs preflighted. Grant shared token read access
through a narrow group and set `PATRON_PRIVATE_GID`; do not make it world-readable.
The public materializer does not change ownership or ACLs. `validate` checks
retained-input signatures and types, not service-user permissions.

Persist the whole MCP home before removing the old backend. Preserve the six
accepted baseline hashes and any operator configuration. Consolidation does not
approve `eu-sparql`, weaken policy or suppress findings. Acceptance requires a
container replacement with retained-hash comparison, not just a restart of the
same writable layer.

## One command and the temporary operator

The host needs its existing Docker CLI and POSIX shell. Node runs in WUD to
resolve the manifest and authenticate the operator pull; credentials stay in
that service. The operator contains pinned official Node 22 Bookworm, Docker
27.5.1, Compose 2.33.0 and the image's existing `flock`. Docker 27 is selected for
Engine 24/API 1.43 compatibility. No host Node, Compose, jq or package install is
required.

The operator exists only for an operation. It has a read-only root filesystem,
one writable application-root bind, the existing daemon socket, temporary
`/tmp`, no published ports and no privilege escalation. All capabilities are
dropped except `DAC_READ_SEARCH`, needed to validate retained 0700/0600 stores
owned by different service users. Their original ownership and modes remain
unchanged; no DAC write-override capability is granted.
It auto-removes at exit, has a thirty-minute process deadline, and the broker
also performs scoped cleanup. A fast removal is checked against that exact
container's exit event; disappearance alone is not success. The Docker socket
is privileged daemon access: this is the authorized deployment executor, not an
application service or an isolation boundary against a hostile operator image.

Both launcher and runner force the local Unix socket and verify enrollment
before pulls or service creation:

```json
{
  "schemaVersion": 1,
  "engineId": "<verified-engine-ID>",
  "name": "<verified-hostname>",
  "dockerRootDir": "<verified-Docker-root>",
  "root": "/absolute/patrom-stack"
}
```

Initial migration supplies this metadata from the identified NAS. The recipe
never silently re-enrolls whatever Docker context is active. A controlled process
environment prevents host `POSTGRES_PASSWORD`, `JWT_SECRET`, Compose settings or
remote Docker variables from overriding retained files. Essential private
substitutions fail when absent or empty.

After preparation and publication of a completed release including this recipe:

```sh
/volume2/docker/patrom-stack/stack.sh up
```

Use `recreate` for controlled recreation. `restart` intentionally performs the
same current-manifest resolution and forced recreation. Every operation first
pulls and verifies images, checks Compose without printing resolved private
configuration, waits for readiness and checks the resulting project.

The runner delegates private application and frozen MinIO pulls to existing WUD
authentication. Public images use its ordinary Docker client. The native Node
entry point additionally accepts `--registry-auth docker` for an already
logged-in client, but the Docker-only launcher never extracts Portainer secrets.

## Serialization and initial migration

External WUD must bind `<root>/overlay/update-state` at its configured
`PATRON_UPDATE_STATE_DIR`, set `PATRON_UPDATE_PROJECT=patrom-stack` and retain
backend/frontend container names. Both paths must open the same underlying
`running.lock` with permissions allowing their authorized identities. Kernel
`flock` serializes them and process death releases ownership. The existing WUD
timer remains independent of image-notification edges.

A released lock does not prove a prior update finished. The whole-project runner
refuses malformed or unfinished WUD journals under that lock, allowing scoped
WUD recovery to finish before Compose changes referenced container IDs.

Initial migration also holds WUD's old lock until scope handoff. Stop only
application writers and PostgreSQL cleanly before relocating storage. Remove old
container-name collisions only after private inputs and MCP state are durable.
Shared gateways, tunnel and unrelated applications are outside that stop scope.
The recipe does not bypass API refusals or credential-redaction boundaries.

## Review and acceptance

Rendering takes the same kernel lock and writes public files only. It refuses
an enrolled root, private service directories or an operational deployment
record. Review unpublished changes in a separate temporary root:

```sh
node deployment/patrom-stack/stack.mjs render \
  --root /tmp/review/patrom-stack \
  --pair-file /path/to/completed-pair.json \
  --recipe-dir /path/to/patron-build
```

Local recipe/manifest files are allowed only for review rendering. Operational
commands resolve a completed remote release. A review render does not establish
that its source revision was published or deployed.

```sh
node /volume2/docker/patrom-stack/stack.mjs validate \
  --root /volume2/docker/patrom-stack
node --test deployment/patrom-stack/*.test.mjs
```

Tests cover pair/operator selection, one-root coverage, private input types and
durable markers, symlink rejection, A-to-B recreation, offline refusal to replay
A, MinIO content mismatch, shared locks and recovery journals, automatic runner
refresh, engine enrollment, controlled environment precedence, anonymous-volume
refusal, interrupted writes, registry-error redaction, PostgreSQL module/image
provenance, database-first ordering and forward recovery after DDL. Live acceptance adds
native Compose/daemon admission, credential equality, data identity/counts,
service-user permissions, MCP hash survival, cached OCR ingestion, local
384-dimensional retrieval, Business document reads, Free LLM policy and Windows
connectivity. Gemini embedding remains research only.
