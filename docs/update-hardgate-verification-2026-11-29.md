# Upstream-update hardgate verification — 2026-11-29

## Scope and status

This report covers the official Windows desktop installation, the paired Docker deployment, gateway routing, and the external OCR adapter. It supersedes the operational approach in the earlier [Windows maintenance report](windows-verification-2026-11-29.md).

**Implementation and live acceptance are complete.** Docker automatically deployed the completed image pair, and Windows completed two genuine reinstalls of the current official release with profile, private configuration and the official update feed preserved. Both applications passed post-update OCR, local embedding and chat checks. The native Windows Business selection also survived a normal launcher restart.

**Addendum, 2026-11-29 05:44 CET:** the completion statement above records the tested application-image and Windows-installer scope. Subsequent consolidation review found that upstream's PostgreSQL migrations still require manual execution; the paired Docker updater did not yet cover a future release that changes that schema. The overall unattended Docker update hardgate therefore remains incomplete until the external release-bound migration stage is implemented and verified. The current database is consistent: all 24 official migration files match all 24 live ledger entries, with zero pending files and zero checksum drift. The [consolidation plan](superpowers/plans/2026-11-29-patrom-stack-consolidation.md#task-5--close-the-postgresql-schema-update-hardgate-gap) tracks closure; the earlier actual rollout and installer evidence below remains valid for its tested scope.

**Addendum, 2026-11-29 06:29 CET:** the external PostgreSQL gate is now published in recipe `cf1b33341f7a36b79ef6b27bc18023e1adfb7a13`. The actual natural WUD cycle completed its A-to-B deployment at `05:27:22.536Z` with both applications healthy, exact pair `sha-21a007717e641a3f3f96`, checked current ledger (`applied:0`) and no pending cleanup. Isolated PostgreSQL 17 tests verified forward SQL, namespace placement, idempotence, historical/identity rejection and atomic DDL-plus-ledger rollback. Whole-project recreation remains in progress. A later Business acceptance exposed a separate currently failing Codex slot and an ignored gateway SSE error event; the historical successful Business tests below must not be read as proof that the current route is already repaired. Current evidence and remaining acceptance are recorded in the [consolidation report](consolidation-verification-2026-11-29.md).

## Initial hardgate failure and replacement design

The initial installations did not satisfy automatic upstream-update preservation. Windows customization and gateway configuration lived in replaceable application resources. Docker had upstream image builds and WUD notifications, but no automatic paired deployment. Strict source-patch anchors could also stop future upstream builds.

| Requirement | Windows implementation | Docker implementation |
| --- | --- | --- |
| Follow official upstream | Preserve the official updater, release feed, download and installer verification | Resolve current official Patron and seven MCP repository revisions on every source check |
| Keep customization outside the upstream project | Persistent external runtime and contextual recipes under `%LOCALAPPDATA%\PatronOverlay` | Public build recipes applied only to disposable upstream checkouts |
| Preserve private configuration | External `overlay.env`, injected into the backend after upstream defaults | Private runtime/Portainer configuration retained across container replacement |
| Automatically restore compatible customizations | Official-installer handoff, post-install repair, normal launcher and user-logon watcher | Apply and verify overlays on every changed source/build fingerprint |
| Avoid freezing an old backend onto a new release | Transform the newly installed modules; never copy a stored old module over them | Build the newly resolved source; never reuse an old source tree as the new version |
| Handle incompatible optional changes | Preserve the new upstream files, skip optional transformations and record incompatibility | Discard failed candidates; retry the same new revision without optional source overlays if needed |
| Recover interrupted operations | OS-serialized process lease, process birth identity and generation-safe release | Kernel `flock`, durable scoped journal and independent periodic reconciliation |

The compatibility fallback preserves the ability to advance upstream; it does not promise that an incompatible customization remains available. A future change to upstream packaging or updater internals can still require a recipe correction. The implementation and tests are explicit about that boundary.

## Docker publication and automatic deployment

GitHub Actions checks upstream hourly, at minute 27. The fingerprint includes the recipe revision, all resolved upstream revisions and a hash of the public frontend configuration. An unchanged fingerprint skips the expensive build. An authenticated heartbeat is written to the separate `automation-state` branch, without changing the recipe fingerprint. This is an inactivity-prevention mechanism, not a completed 60-day observation.

The updater consumes an atomic completed-pair manifest containing both immutable image digests. It verifies and pulls both images before replacing either service, preserves the private runtime settings and mounts, and requires both replacement health checks. The existing WUD instance runs the scoped trigger and an independent reconciliation at startup and every 15 minutes. Its original watcher and unrelated notification policy remain in place.

Published build evidence:

- Recipe: `95044117d8c8dd169101c90314bcfe815a59d947`.
- Official Patron source: `66055857db5316735c7e970daa75e24ed50a1104`.
- Image pair: `sha-b54fdaff40dcf0a9cc46`.
- [CI run 46218164877](https://github.com/elconcept/patron-build/actions/runs/46218164877): successful build, both image pushes, completed-pair publication and heartbeat. The completed pair was published at 03:03:59 UTC.
- Compatibility: `complete`; all eight source overlays and the local OCR runtime overlay applied.
- Docker suite: 30 passing tests, including interrupted replacement, paired health failure, manifest-order races, unchanged-source state recovery, configuration preservation and the two live-discovered API 1.43 network regressions.
- Replaying all source overlays on a configured tree reports `already-satisfied`. Deliberately changing a web-origin anchor skips only that candidate and applies the remaining seven.

| Role | Published immutable digest |
| --- | --- |
| Backend | `sha256:c476c9c1787b7896f904edee94371c1e4f7e3d287400ad936d749ed04d4261ce` |
| Frontend | `sha256:b91388b7548b94e11779fe95797d5f851dfddef1400a6635f72ebd9332ac0053` |

The corrected pair was deployed by the next natural WUD timer at **03:05:43.961 UTC**. The reconciler reported **`complete` / `updated` at 03:09:14.180 UTC**, with the expected pair tag, `overlayMode:complete`, both health checks passed and `cleanupPending:[]`. Both previous containers were removed. No manual image replacement, direct reconciler invocation or controller restart was used to trigger this deployment. Private OCR configuration and successful post-update application acceptance are recorded separately below.

After the single private OCR/label configuration update, a controller-only WUD restart at 03:16:06 UTC automatically reconciled to `current` at 03:16:22 UTC. Both Patron container IDs and start times were unchanged, both remained healthy, and their HTTP health probes returned 200. Provider configuration fingerprint, database path, data/cache mounts and packaged relay configuration were preserved. The private compose uses `pull_policy: if_not_present` for both `backend-latest` and `frontend-latest`, leaving verified immutable pulls to the reconciler. A cold installation with no local images should select its initial pair from the completed manifest; two independent moving-tag pulls are not an atomic publication boundary.

The first automatic attempt used the earlier pair `sha-5bbbc0cf5a7e2139bc71` from [CI run 46216661715](https://github.com/elconcept/patron-build/actions/runs/46216661715). It started from the installed WUD timer at 02:50:43 UTC, pulled and verified both images, and then exposed a live API compatibility defect. The Synology daemon is Docker 24.0.2 / API 1.43. The backend has three dynamic network attachments, while that API rejects attaching multiple networks in the container-create request. No replacement container was created. The reconciler restored both original services to healthy state at 02:54:28 UTC. A minimal request with no runtime environment, mounts or process start reproduced the rejection. A separate unstarted validation container confirmed that single-network creation plus two secondary-network connections succeeds on this daemon, and was removed immediately. The corrected production sequence is covered by the successful natural-timer deployment above.

This version difference is documented in the [Docker Engine API history](https://docs.docker.com/reference/api/engine/version-history/): multiple network endpoints at container creation were introduced in API 1.44. Restoring the old pair after the real failure is observed recovery evidence, not successful update evidence.

## Windows official installer lifecycle

The external runtime keeps the original release feed and updater download path. It adds a six-hour check while the application stays open. Downloaded updates are automatically applied after a minimum one-minute delay, preferring one minute of system idle and imposing a fifteen-minute grace limit.

At the official installer-spawn boundary, the helper rechecks SHA-512, waits for the old application to quit, runs the official installer silently, waits for completion, reads the new resources, reapplies compatible recipes and restores launch shortcuts. Private configuration remains outside `resources`. The normal launcher and user-logon watcher cover startup and replacement outside this path.

The current official release is PATRON 1.4.0. Its installer is unsigned and has no configured publisher name. The overlay preserves the official HTTPS/feed and SHA-512 checks; it does not claim a publisher-signature guarantee that upstream does not provide.

Native validation before the final live replacement:

- The pre-replacement JavaScript suite passed all 26 tests on the target Windows host. Two subsequently added native watcher regressions also passed. The final portable run had 28 tests: 26 passed and two Windows-only tests skipped. Six native privacy assertions verified repeat provisioning, directory boundaries, marker/content preservation and removal of a seeded foreign ACL grant.
- A separate replacement fixture used pristine resources extracted from the checksum-verified official installer.
- Actual pristine file replacement regenerated the overlay.
- A simulated compatible future version retained unrelated new upstream changes.
- Incompatible new files were preserved without partial optional edits, while bootstrap availability and the original update feed were checked.
- Private configuration and the existing application profile were preserved.
- Native concurrency tests exercised multiple processes, stale ownership, PID reuse and generation-safe release.

The first actual official NSIS reinstall finished with exit code 0 at 02:59:22 UTC. The helper reapplied compatible resources and the bootstrap, relaunched the application, and the official updater reported current version 1.4.0 with the overlay hook and six-hour timer active. Both live installer tests use the actual current official 1.4.0 installer; they must not be described as installing a future release.

The **second genuine official reinstall completed successfully**: installer and verification orchestration both exited 0, in 553,422 ms. Backend and frontend returned HTTP 200. The same database inode/birth time and stable profile hash were preserved; private overlay configuration and official feed hashes were unchanged. `resources/backend/.env` was absent, with private configuration remaining outside the replaced tree. The actual restarted main process reported compatible resources, bootstrap installed, completed physical repair, updater hook active and a fresh official `current` check for 1.4.0 at 03:17:55.671 UTC. Overlay recipe fingerprint was `114b1ba1cd63dfe6`.

The first live pass exposed a real upstream-uninstaller failure: one generated Next route-cache file had a 250-character installed path and a 263-character path after NSIS relocation into its temporary `old-install` directory. The old uninstaller returned exit code 2 and retried. Removing only that disposable cache file allowed the same official installer to proceed to extraction. The persistent correction uses a shorter private temporary directory in the installer child environment; it does not modify the installer or global Windows environment. During the successful second pass, NSIS relocated the recreated 250-character synthetic cache path into its own short-temp `old-install` tree: the observed destination was 248 characters, within the regression test's 249-character bound. File content survived the move and the official installer removed the synthetic cache; no one-time cache deletion was used in that pass.

The retry and relocation behavior was checked against the exact [electron-builder 26.15.3 installer utility](https://github.com/electron-userland/electron-builder/blob/electron-builder%4026.15.3/packages/app-builder-lib/templates/nsis/include/installUtil.nsh) and [uninstaller](https://github.com/electron-userland/electron-builder/blob/electron-builder%4026.15.3/packages/app-builder-lib/templates/nsis/uninstaller.nsh). The elevated wrapper is tested with a harmless child; the actual current per-user installation does not require UAC, so a real elevated installer run is not claimed.

Live startup also exposed Electron's ASAR filesystem virtualization: the ordinary `fs` module treats an archive as a directory. The external engine now uses Electron's documented [`original-fs` mechanism](https://www.electronjs.org/docs/latest/tutorial/asar-archives) for physical resource/archive operations and ordinary Node filesystem access outside Electron. The actual packaged main process on Electron 35.7.5 confirmed physical repair and accurate compatible/bootstrap status, with `process.noAsar` unchanged. The separate `ELECTRON_RUN_AS_NODE` import also succeeded.

The final replacement verifier compares the existing database file identity, a hash of stable profile settings, private configuration hash and the official update-feed hash. It deliberately excludes `health.instance_id`, which is an upstream per-launch UUID and is expected to change on restart. No private hash inputs are emitted.

The watcher also received an independently reproduced PID-reuse correction. A bare PID file could mistake an unrelated live process for the watcher and suppress recovery. The final watcher holds a separate lifetime lease using process birth identity and a generation token; the short operation lease remains independent. The native lifecycle test ignored an unrelated legacy PID, excluded a duplicate watcher, exercised the operation lease, terminated only its own watcher, and started and retained a new owned generation. This correction required a watcher restart, not another installer run.

The final normal launcher restart returned backend/frontend HTTP 200, `ready`, compatible resources, bootstrap installed and the official updater hook active. The actual picker and status bar both retained `gpt-business`. Desktop/menu launchers and the user Startup watcher shortcut were verified. Exactly one live watcher matched its PID/birth lease. The sanitized [Windows verification record](../overlay/windows/verification-2026-11-29.json) contains the installer, runtime, watcher, UI and application observations.

An independently launched or renamed manual installer can briefly start an unmodified application before the watcher detects replacement. No machine-wide interception is installed. Arbitrary future updater internals are not guaranteed by a fixture test.

## Business routing and visible model choices

The default OpenAI choice is `gpt-business`, displayed as **ChatGPT Business (Codex → GPT Web)**. Its ordered route uses two existing Codex Business/team connections, followed by the actual GPT Web Gateway connection in a Business browser workspace. A separate Plus connection is excluded from the Patron Business route.

The picker also exposes exact Codex choices `gpt-6.2-astra`, `gpt-6.2-sol` and `gpt-6-astra`. Exact model choices remain exact; the Business alias is the route that allows the Web fallback. Anthropic Opus/Sonnet 5.5 and all four Gemini 4 choices remain. Auxiliary defaults use Argon for titles and Hydrogen for tabular review.

Verified gateway behavior includes native Responses requests, SSE completion, an induced first-provider failure followed by the actual Web proxy, and a tool-bearing request that bypasses the Web proxy and succeeds through Codex. Temporary test routes and keys were removed.

The Web Gateway ignores the requested model name. It uses ordinary ChatGPT modes rather than providing an exact GPT-6.2 Codex model. Its capability metadata excludes tools, structured output, vision and attachments. One earlier Web SSE attempt failed; a subsequent actual translated SSE run completed. This is a functional fallback with narrower capabilities, not a guarantee of Codex-equivalent behavior.

The Docker browser test showed Business as the initial default and retained an explicitly selected `gpt-business` across reload. The picker had all four intended OpenAI choices and exactly one Free LLM choice. This was an authenticated isolated test context; the separate operator browser's existing saved preference was not changed. On Windows, the actual operator selection was changed through the normal dropdown to Business and remained `gpt-business` after a normal launcher restart.

Official references: [ChatGPT Business models](https://help.openai.com/en/articles/12003714-chatgpt-business-models-and-limits), [ChatGPT Work and Codex](https://help.openai.com/en/articles/20001275-chatgpt-work-and-codex), [GPT Web Gateway 2.17.1](https://github.com/stufently/gpt-web-gateway/blob/v2.17.1/README.md).

## One Free LLM and ordered free-only fallback

Patron exposes one OpenRouter choice, **Free LLM**, routed to `patron-free-llm`. Legacy picker aliases resolve to that choice. The gateway combo contains only models that are available on the connected accounts, accept and produce text, have a `:free` identifier and advertise zero prices. There is no paid fallback, wildcard route or paid compression model.

Verified order on 2026-11-29:

1. `nvidia/nemotron-3-ultra-550b-a55b:free`
2. `baidu/ernie-5.5-flash-preview:free`
3. `particle-ai/particle-1:free`
4. `nvidia/nemotron-3.5-super-vl:free`
5. `nvidia/nemotron-3.5-lightning:free`
6. `recursive/flint-v1.0:free`
7. `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free`
8. `liquid/lfm-3-1.7b:free`

All eight returned text in live probes. Two publicly listed Gemma free variants were unavailable to the connected accounts and were excluded. The order is an explicit operator heuristic based on model family, capacity and capabilities, not an objective benchmark ranking. Requests requiring JSON or tools use the capability filter before fallback.

A dedicated non-root refresher runs every six hours. Its first installed cycle reported eight eligible models across two live accounts and `paidFallback:false`. It reads catalogues and updates scoped routing policy without inference requests. Unknown newly eligible models follow the reviewed order until explicitly ranked. Periodic discovery cannot guarantee instantaneous revocation during a management outage or a price change between refreshes.

Free service availability and request quotas remain account/provider limits. An explicit fallback list must itself remain free; merely placing one free model first does not make a later paid fallback free. See [OpenRouter free variants](https://openrouter.ai/docs/guides/routing/model-variants/free) and [request limits](https://openrouter.ai/docs/api_reference/limits).

## Azure OCR through the existing external-command contract

The operator's private, unmodified Azure ADI converter is deployed in a separate service. Its skill and hardcoded Azure credentials are absent from the public repository and images. Patron uses its existing `PATRON_OCR_CMD` contract with a generic relay. No Azure SDK or Azure-specific conversion backend is added to Patron.

The service is shared by both applications and keeps a persistent content-addressed cache, original source, raw Azure result and conservative monthly page ledger. It runs from an official Python image as a non-root user, with its own Docker volume. The application holds only a service token; the Azure key stays in the service.

Live shared-service verification:

- A three-page raster PDF exercised physical splitting into requests of at most two pages.
- A PNG exercised image conversion while retaining pixel resolution.
- All three PDF page markers, page-specific codes, Polish diacritics and the amount `12 345,67` were recognized.
- Repeated input hit the cache. Cache reuse survived a service restart.
- The bridge ledger records four reserved pages against its configured 500-page monthly budget. This is bridge usage, not the remaining quota of the whole Azure account.
- Seven adapter tests passed, covering budget reservation, failed-submission deduplication, cache persistence/integrity, image pixels, input validation and page boundaries.

The converter respects F0 constraints, including two pages and the configured physical byte limit per request. Failed or ambiguous submissions are not automatically repeated. Oversized pages fail explicitly rather than silently reducing resolution. There is no silent engine fallback.

This is cloud OCR. Selecting a local chat model does not make the independently configured OCR local. The local Tesseract option remains available through configuration. Embedding is separate and remains local with multilingual E5-small, dimension 384.

### Post-update Docker application verification

Both exact cached fixtures were uploaded through the actual application, not submitted only to the OCR service:

| Check | Observed result |
| --- | --- |
| Three-page scanned PDF upload | HTTP 201; three indexed chunks with pages `[1, 2, 3]` |
| PNG upload | HTTP 201; one indexed chunk with page `[1]` |
| Embedding | `Xenova/multilingual-e5-small`; every stored vector was 1,536 bytes / 384 float32 dimensions |
| PDF attachment chat | HTTP 200 through `gpt-business`; one `read_document` invocation; all three POLIGON codes, signature, amount and Polish sentence returned with citations |
| PNG attachment chat | HTTP 200 through `gpt-business`; one `read_document` invocation; correct single-page code, signature, amount and Polish sentence with citations |
| Streaming | No error events in either actual tool roundtrip |
| Synthetic cleanup | Both chats and both documents deleted with HTTP 204; zero remaining associated chunks; temporary test authentication revoked |
| Governance UI | `Zmień`, MCP status, evidence entry point and USA-consent banner visible; cloud posture resolved |
| Audit | Authenticated page accessible, one valid chain, no verification findings |
| MCP | Active, `enforce`; the later UI observation showed 21 decisions in 24 hours and three blocked/review decisions |

MCP counts changed during testing; the earlier API snapshot had two `human_review` decisions and zero `denied`. The result must not be presented as zero blocked decisions. Server-mode audit returned `guardKnown:false`: upstream intentionally cannot read the PostgreSQL guard threshold through PostgREST, while chain verification itself succeeds. This does not justify inventing a positive guard attestation or disabling the existing controls.

### Post-update Windows application verification

The native application passed the same cached Azure PDF and PNG inputs through upload, indexing and chat:

| Check | Observed result |
| --- | --- |
| Scanned PDF and PNG | Four total indexed chunks, correct page markers and Polish text |
| Local embedding | `Xenova/multilingual-e5-small`, dimension 384; document-scoped vector retrieval succeeded |
| Lexical retrieval | The exact-code page was recalled at rank 3 within the top three results; upstream FTS uses OR terms, so shared code tokens do not guarantee rank 1 |
| Business attachment chat | Actual `gpt-business` response invoked `read_document` and returned the expected fixture code and amount |
| Free LLM | The single visible route returned the exact requested marker |
| Audit | Chain verification succeeded; `guardKnown:true`, no pending reset |
| MCP and provider policy | Active `enforce`; USA providers allowed; Hydrogen selected for tabular review |
| Synthetic cleanup | Both test documents and chats deleted |

An initial smoke assertion incorrectly required the exact lexical page at rank 1. The assertion was corrected to measure recall within the returned top three and record the observed rank; production retrieval behavior was not changed to satisfy that test. Reusing the fixtures left the shared bridge ledger at four pages after both applications completed acceptance.

Official references: [Azure service limits](https://learn.microsoft.com/en-us/azure/ai-services/document-intelligence/service-limits?view=doc-intel-4.0.0), [Document Intelligence pricing](https://azure.microsoft.com/en-us/pricing/details/document-intelligence/), [Layout model](https://learn.microsoft.com/en-us/azure/ai-services/document-intelligence/prebuilt/layout?view=doc-intel-4.0.0).

## Independent review and publication hygiene

The independent implementation reviews found no unresolved Critical or Important defects in the reviewed changes. An earlier combined Docker/Windows run passed 49 tests, with one Windows-only test skipped on Linux. Subsequent live-discovered fixes were verified by the final 30-test Docker suite, the native Windows suite and focused watcher/ASAR regressions described above, followed by actual application and installer checks. These counts refer to different stages and must not be added as though they were one suite. The seven OCR tests, free-pool policy self-test and shell syntax checks also passed.

Review repaired concrete failures in stale-lock ownership, watcher PID reuse, installer error handling, optional-target drift, ASAR directive preservation and physical access, installer argument ordering and temporary-path length, Docker publication retry, network attachment compatibility and interrupted pair recovery. These were exercised as failure cases rather than inferred from the happy path.

An exact-value scan of the final 103 public files checked five private values and found no operator Azure endpoint/key, OCR service token or gateway management credential. The complete Windows publication contains 25 files, including its provisioning dependencies and sanitized verification record. The private skill, configuration and operator screenshots remain outside the public repository.

All synthetic application fixtures were removed: two final documents/chats on Docker, and four documents plus two chats across the Windows attempts. Docker test sessions were revoked. Remote acceptance files and screenshots, Windows installer/download/extraction staging, receiver remnants and temporary probes were removed. No temporary maintenance or old update containers remained. The private Windows installer-temp directory contains only its ownership marker. Persistent overlay runtimes, private configuration, local evidence and the shared OCR cache remain; the cache makes repeated identical verification inputs reusable without resubmitting them to Azure.

No database or application backup was created for this test deployment.
