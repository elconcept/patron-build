# Automatic upstream builds and paired Docker rollout

This directory contains public, reproducible build overlays and a narrowly configured updater. The official Patron and bundled MCP repositories are resolved from their current upstream `HEAD` on each source check. They are cloned into a disposable build directory. No deployment edit is committed to an upstream checkout.

## Source checks and compatibility

The GitHub Actions workflow checks sources hourly. Its fingerprint includes the recipe commit, each resolved upstream commit, and a hash of the public frontend configuration. An unchanged fingerprint reuses the existing image pair and skips the large build after inspecting both retained image reports. A separate `automation-state` branch receives an authenticated heartbeat only after successful complete-release verification; this creates real repository activity without changing the recipe fingerprint or requiring a new personal token.

Each optional source overlay runs against a temporary candidate. Failed commands or verification discard the entire candidate, and the next overlay continues against the unchanged source. Results are `applied`, `already-satisfied`, or `skipped`. If the patched image build fails, the same upstream revision is retried once without optional source overlays. This is reported as `upstream-fallback`. A clean upstream build failure remains a failed build and is retried on the next scheduled check.

The full compatibility report is included in both images at `/app/overlay-status.json`; the completed pair manifest carries its result projection. The updater's private status file records the aggregate `overlayMode` with the deployment result. Local compatibility builds may produce `partial` or `upstream-fallback`, but production publication refuses both. The shared `release-guard.mjs` requires every source overlay declared by the current recipe (currently ten) plus `local-ocr-runtime`, with no skipped, missing or duplicate result. It also checks the actual checkout revision, the complete source-lock fingerprint and agreement between source/runtime, image and pair reports. It runs before image pushes and state/heartbeat publication, including unchanged-release paths. A failed gate preserves the previously published pair until the source incompatibility is repaired.

The source catalog is intentionally explicit. Future incompatible upstream packaging changes or a genuinely broken upstream release can still require a recipe correction. The automation does not claim to make arbitrary future code healthy or bypass failed baseline runtime checks.

## Publication boundary and recovery

Both images share a fingerprint tag and upstream revision, with explicit `backend` / `frontend` role labels. Immutable images are pushed first, followed by their moving tags. Only then is `state/pair.json` committed atomically to `automation-state`, with both immutable registry digests, source provenance, compatibility status, and the updater SHA-256.

If registry pushes succeed but the state publication fails, the next unchanged-source check verifies the existing public state against both registry digests. Missing or stale state is reconstructed from the already-built immutable images and their packaged report, without rebuilding. State publication is retried even when the images were already current.

## Scoped WUD trigger

`bootstrap.mjs` produces the private deployment's non-secret command configuration. The command downloads the completed manifest, fetches `reconcile.mjs` from its exact recipe commit, verifies the recorded SHA-256, and imports the module in memory. No updater source is installed in a host directory. Registry credentials remain in the existing WUD environment and are never included in state or output.

The command trigger is automatic and excluded by default. Only explicitly labelled Patron containers opt in. `ONCE=false` is required: installed WUD 9.8.0 invokes the trigger on every eligible check while an update remains available, including when the digest has not changed since the preceding check. This closes the ordering race where WUD sees a new image digest before the completed manifest is published. The existing watcher schedule remains unchanged. A small supervisor preserves WUD’s original entrypoint and command and independently invokes the same verified bootstrap at startup and every 15 minutes. This also recovers an interrupted swap when both original containers are stopped and the normal WUD watcher would omit them; it grants no new Docker access and changes no unrelated update policy.

The updater validates the configured image repository and exact Compose project/service scope, pulls and verifies both digests before stopping either service, and replaces the pair together. It preserves deployment environment overrides, data/cache mounts, network aliases, restart policy and ports, while inheriting new image defaults such as its entrypoint. Both health checks must pass. Failed replacement health restores the previous complete pair. Before ordinary name lookup, startup recovery reads the durable, scoped update journal: an interrupted pre-health swap restores the original pair, while a durable paired-health commit keeps the healthy replacements and completes old-container cleanup. A replacement created immediately before its journal write is recovered through its exact expected name, project, role, image ID and pair labels. Successful deployment does not send application messages or modify unrelated containers.

The updater uses WUD's existing `/store/patron-update` for a kernel-held `flock` and sanitized deployment status. The installed WUD image supplies `/usr/bin/flock`; its open descriptor is held by Node, so a process or container crash releases the lock automatically. Persistent lock-file bytes and reused process IDs never prevent recovery. A reported `current` result is a no-op only when both exact images are running and healthy. Manifest and updater-source downloads have absolute timeouts. Docker requests use inactivity timeouts, and health polling has a configured deadline; an active Docker transfer can outlast its inactivity timeout. WUD's child-command errors are logged by WUD rather than propagated as a trigger failure, so the reconciler status and actual container health are the completion evidence.

## External OCR

The public OCR relay is packaged as `/app/overlay/ocr/relay.cjs`. Its service endpoint and token are private deployment configuration, preserved across image replacement. They are absent from the recipe, image layers, compatibility report and source archive. The default local Tesseract option remains available when its optional runtime overlay is compatible. No host overlay mount or privileged provisioning container is required.

## PostgreSQL release gate

The published pair includes the official forward sections read from Git at the pinned upstream revision, plus the native SHA-256 of each complete migration file. The bundle hash is recorded in the backend image and the completed manifest. The manifest also identifies the checksummed migration module from the exact recipe revision.

WUD and the whole-project lifecycle compare the release catalog with the existing `public.schema_migrations` ledger on the uniquely scoped healthy `db` service. An already applied release needs no PostgreSQL DDL. History changes, a missing ledger, schema gaps and incompatible recovery intent block app replacement. For pending changes, the lifecycle records its intent and stops the old Patron writers before running the forward SQL. PostgreSQL serializes the SQL changes and ledger inserts in one transaction. Database credentials stay inside the `db` container.

After a failed migration with an unchanged ledger, WUD can restore the prior image pair. After a commit, the lifecycle keeps the prior writers stopped and retries forward with the same compatible release or a successor that retains the required migration checksums. The recovery intent survives an ambiguous transport failure and is cleared after the replacement pair passes its health checks. Existing container health checks establish liveness.

## Verification

Run `node --test overlay/docker/*.test.mjs`. Tests cover candidate rollback, upstream-satisfied/idempotent overlays, pair provenance, state publication recovery, unchanged-source state reuse, no-op reconciliation, digest-before-manifest ordering, private configuration preservation, image pull failure, paired health rollback, interruptions after rename/create, post-health cleanup recovery and independent event-free periodic checks. Live acceptance also requires observing an actual automatic new-pair rollout and checking the final image labels, health, compatibility report and preserved private runtime settings.
