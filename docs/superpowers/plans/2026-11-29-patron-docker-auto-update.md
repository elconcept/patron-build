# Patron Docker automatic update implementation plan

> **For agentic workers:** Use superpowers:executing-plans. Root has authorized implementation and deployment without further confirmation; root coordinates the final commit and publication.

**Goal:** Automatically follow the official upstream in disposable builds and roll out a verified backend/frontend pair without an incompatible optional overlay freezing upstream updates.

**Architecture:** A central transactional runner applies the existing source overlays in temporary candidates and records applied, already-satisfied, or skipped outcomes. The workflow publishes an atomic completed-pair manifest only after both private images have been pushed, and maintains repository activity through its authenticated Actions token. A scoped WUD command reconciler consumes that manifest, pulls both immutable digests before changing containers, replaces only the Patron pair, and health-checks both services.

**Tech Stack:** Node 22+, GitHub Actions, Docker Engine API, WUD command trigger, existing Portainer-managed Compose stack.

**Spec:** [Automatic upstream updates and reproducible overlays](2026-11-29-patron-update-overlay-hardgate.md).

## Global constraints

- The upstream repository is never committed, pinned permanently, or used as a long-lived fork.
- Existing configure scripts remain independent recipes; a central runner contains compatibility policy.
- An incompatible optional overlay is reported explicitly and is not claimed to work.
- A failed upstream build or failed runtime health check remains a real failure; do not label an unusable update successful.
- Preserve the runtime environment, cache/data mounts, network aliases, cloud classification and the private OCR relay configuration.
- Keep all credentials, private addresses and private OCR implementation outside this public repository.
- No root provisioning helper, no new credential extraction, and no change to unrelated applications.
- Existing WUD notification behavior is retained. The new command trigger applies only to Patron.
- Root owns publication and the model-picker/Windows/OCR changes.

## Review focus

- A recipe that edits a file and then fails must not leave partial changes in the next candidate.
- Upstream-native/idempotent capability handling and incompatible overlays must both allow the next upstream build.
- A published backend without a matching frontend must never start a rollout.
- Rollout failure after stopping one service must restore the old complete pair, retaining environment and mounts.
- Scheduled source checks must not silently disappear after 60 days of repository inactivity.

## Task 1: Central transactional overlay runner

**Files:** create `overlay/docker/apply-overlays.mjs`, `overlay/docker/overlays.mjs`, `overlay/docker/apply-overlays.test.mjs`.

**Interface:** `applyOverlays({root, recipes, reportPath})` returns a JSON compatibility report; each recipe supplies ordered commands, optional verification commands, and an ID.

- [x] Add failing tests for partial-write rollback, one skipped recipe followed by a successful one, an already-satisfied recipe, and failed verification.
- [x] Implement isolated candidate copies and commit only verified file changes.
- [x] Record exact overlay status and a bounded failure reason, without environment values.
- [x] Verify repeat application against a fresh upstream checkout and a deliberately drifted fixture.

## Task 2: Build, completed-pair publication and heartbeat

**Files:** modify `scripts/build.sh`, `scripts/publish.sh`, `.github/workflows/build.yml`; create `overlay/docker/publish-state.mjs` and tests.

**Interface:** versioned `pair.json` contains the recipe/upstream revisions, common pair tag, both immutable image digests and compatibility report. Publication uses the Actions token and an isolated state branch.

- [x] Route existing source overlays through the central runner before dependency builds.
- [x] If optional overlays cause a compilation/runtime gate failure, retry once from the pristine same upstream revision and record the clean-source fallback.
- [x] Keep packaging and baseline runtime checks separate from optional OCR/source capability checks.
- [x] Publish the completed pair only after both immutable and moving image tags are available.
- [x] Add a scheduled heartbeat using the existing Actions token; do not require a new PAT or send notifications.
- [x] Test that incomplete pairs cannot be published and unchanged scheduled runs still maintain the heartbeat.

## Task 3: Scoped automatic pair reconciler

**Files:** create `overlay/docker/reconcile.mjs`, `overlay/docker/reconcile.test.mjs`, `overlay/docker/README.md`.

**Interface:** `reconcile({docker, manifest, config, state})` validates the manifest, pulls and verifies both images, preserves the two current container configurations, replaces the pair and waits for both health checks. The command runner reads the existing WUD registry configuration internally.

- [x] Add tests with a small fake Docker HTTP server for no-op, mismatched pair, pull failure, successful replacement and health rollback.
- [x] Restrict targets and registry repository through explicit private configuration.
- [x] Preserve environment, mounts, restart policy, port bindings and network aliases without logging environment values.
- [x] Serialize runs with a private local state lock and write a compatibility/deployment result.
- [x] Configure WUD AUTO command trigger with INCLUDEBYDEFAULT=false, opting in only the two Patron services.

## Task 4: Install and replay

**Runtime:** configure WUD to import the exact-version public reconciler in memory and keep only sanitized state in its existing store. Add opt-in trigger labels and private OCR environment overrides through Portainer. Package the public relay in the backend image; no new host mount, host-file provisioning, or privileged helper is used.

- [x] Re-read current Compose and preserve the latest root-owned OCR/runtime configuration.
- [x] Install the scoped trigger without changing other application update policies.
- [x] Publish the root-approved recipe, let the automatic command acquire and deploy the new pair, and observe both health checks.
- [x] Verify the exact image pair, source labels, persisted configuration and compatibility status after replacement.
- [x] Record actual automated replay evidence and the honest limitation that unknown upstream build/runtime failures cannot be pre-guaranteed.
- [x] Restart only the installed WUD controller and observe automatic startup reconciliation reporting the current pair without replacing either Patron container.

## Initial audit observations (before implementation)

- Existing workflow is active and a scheduled run succeeded; it resolves upstream HEAD rather than a permanently pinned version.
- Existing WUD 9.8 watches digests every six hours and has only an NTFY trigger. It currently does not redeploy containers.
- Existing Portainer stack has neither Git-based AutoUpdate nor another automatic rollout.
- Existing strict string/git-apply checks can freeze image publication on overlay drift; the central runner changes that policy.
- Main and auxiliary image tags are promoted sequentially, so completed-pair publication is the reconciliation boundary.
- GitHub documents disabling public scheduled workflows after 60 days without repository activity; the state branch heartbeat addresses this with the existing token.


## Review-driven recovery checks

- A successful registry push followed by failed GitHub state publication is recovered without rebuilding existing images.
- WUD `ONCE=false` was replayed against the installed 9.8.0 handler: unchanged available digests trigger again.
- WUD `watchall=false` omits stopped containers, so an independent 15-minute timer in its existing process supervision checks the same exact-revision, SHA-256-verified public updater and manifest and enables interrupted-swap recovery. No new privileges, host mounts or helper containers are introduced.
- Scoped journal recovery covers interruption after rename, after create but before journal persistence, and after paired health but during old-container cleanup.

## Final live acceptance — 2026-11-29 UTC

- The first automatic attempt restored the previous healthy pair after the actual Docker Engine API 1.43 rejected multiple network endpoints in container creation. A bounded unstarted-container probe reproduced the rejection. The corrected implementation creates on the primary network, journals the new ID, and connects secondary networks before starting either replacement. The positive daemon probe and both focused regressions passed; the complete Docker suite passed 30 tests.
- GitHub Actions run `46218164877` published completed pair `sha-b54fdaff40dcf0a9cc46`, recipe `95044117d8c8dd169101c90314bcfe815a59d947`, upstream `66055857db5316735c7e970daa75e24ed50a1104`. Its compatibility report records all nine overlays and mode `complete`.
- The installed supervisor's natural timer started reconciliation at `03:05:43.961Z` and completed at `03:09:14.180Z`. The persisted result was `updated`, both replacement containers were healthy, and no old-container cleanup remained. No manual image deployment or direct reconciler invocation was used to obtain this result.
- The later private Portainer configuration update enabled the packaged OCR relay and retained the provider-configuration fingerprint, database path, data/cache mounts, networks, and latest image tags. Both services use `pull_policy: if_not_present`; the reconciler owns immutable image pulls. A cold reinstall must select initial images from the completed-pair manifest rather than assume an empty cache makes moving-tag pulls atomic.
- Authenticated acceptance uploaded the existing three-page PDF and one-page PNG, indexed three and one chunks with 384-dimensional multilingual embeddings, and used the Business model's actual `read_document` tool to return the synthetic page codes, amount, signature, and Polish text. Both chats and documents were deleted through the API; no synthetic chunks remained and temporary sessions were revoked.
- The visible UI exposed Business, three exact Codex choices, one Free LLM entry, MCP, evidence, consent, model-settings navigation, and the audit page. Business selection survived a reload in the isolated test context; the operator's separate browser storage was not accessed. Audit integrity was OK; the upstream server-mode database-guard status remained unknown, and actual MCP blocked-decision counts remained visible.
- WUD alone restarted at `03:16:06.924Z`. Its installed startup reconciliation reported `current` at `03:16:22.633Z` for the same completed pair. Both Patron IDs and start times stayed unchanged, both Docker health states were healthy, backend `/health` returned 200, and the frontend's configured health path `/` returned 200.
- Sanitized live proof and screenshots are retained outside the public repository. These checks establish the observed build, automatic update, recovery, and restart behavior; they cannot guarantee that every unknown future upstream packaging or runtime change will remain usable. Optional-overlay incompatibility is reported explicitly and does not itself freeze upstream publication. Genuine upstream build or runtime failures remain failures requiring correction.
