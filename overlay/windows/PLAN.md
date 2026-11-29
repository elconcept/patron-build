# Persistent Windows Overlay Implementation Plan

> **For agentic workers:** Use the existing approved autonomous execution workflow. Steps use checkbox syntax for tracking.

**Goal:** Preserve automatic upstream desktop updates while automatically regenerating local customization and persistent configuration.

**Architecture:** A small ASAR bootstrap loads the persistent overlay runtime. Contextual recipes transform current upstream resources, and an external helper finishes the official NSIS update before reapplying and relaunching. A user-scoped launcher/watch process repairs normal/manual installation entry paths.

**Tech Stack:** CommonJS Node 24; Electron 35/electron-updater 6.8.9 integration; PowerShell/WScript for user-scoped deployment.

**Spec:** `overlay/windows/SPEC.md`

## Global constraints

- Official feed, installer validation and user data remain intact.
- Private configuration outside resources; no credential output or backups.
- Contextual current-file transformations only, no frozen compiled module replacement.
- Unknown upstream drift is explicit and starts the new upstream version without partial optional patches.

## Review focus

- Installer failure or cancellation must never apply patches to a half-installed tree or falsely report success.
- Concurrent watcher/bootstrap/update processes must serialize and recognize stale locks.
- ASAR replacement must preserve offsets, integrity data, unpacked entries and unrelated bytes.
- Replacement of shortcuts/resources must not remove private configuration or cause an update loop.
- Optional patch drift must preserve new upstream changes and keep its updater functional.

### Task 1 — Current-resource recipes and archive bootstrap

Files: `recipes.json`, `generate-recipes.cjs`, `engine.cjs`, `engine.test.cjs`.

- [x] Write failing tests for pristine/idempotent/newer-compatible/incompatible resources and ASAR byte preservation.
- [x] Generate contextual recipes from pristine upstream and configured compiled code.
- [x] Implement `planOverlay(resources, recipes)` and `applyOverlay(config)` with complete preflight, atomic file writes and sanitized status.
- [x] Implement minimal tagged bootstrap injection and private environment parsing/allowlist.
- [x] Run focused tests and inspect changes.

### Task 2 — Updater boundary and persistent controller

Files: `bootstrap.cjs`, `controller.cjs`, `runtime.test.cjs`.

- [x] Write failing tests for backend-only configuration precedence, official updater delegation, six-hour polling, idle scheduling, installer checksum, failed install and relaunch intent.
- [x] Implement bootstrap and external helper using the existing official installer-spawn boundary.
- [x] Implement start/apply/watch/update commands, bounded state/log, process lock and bootstrap recovery.
- [x] Run installer orchestration tests plus actual file-replacement tests using pristine official resources.

### Task 3 — Windows deployment and replacement validation

Files: `install.ps1`, `README.md`, `verify-replacement.cjs`.

- [x] Deploy persistent runtime and migrate scoped environment without printing values.
- [x] Install normal launcher and user-logon watcher without machine-wide hooks.
- [x] Replace an isolated tree with pristine official files and a compatible simulated new version; prove regeneration and preservation of new upstream content.
- [x] Exercise actual updater/NSIS lifecycle where feasible without replacing user data or creating a backup.
- [x] Verify the live app after controlled replacement, then remove only synthetic fixtures.
- [x] Record exact evidence and remaining future-compatibility limits; request independent review through the parent.

## Accepted native evidence — 2026-11-29

The machine-readable record is `verification-2026-11-29.json` in this directory. The installed overlay also retains its status, bounded log and individual verification records outside application resources.

- Two genuine official **1.4.0** NSIS reinstalls completed with exit **0**. The final pass used the unchanged official installer and SHA-512 metadata through the final installer helper. This is a same-version replacement test; no newer official release was available to download.
- The first run exposed an actual NSIS relocation failure at a 263-character destination. The final pass retained a synthetic 250-character installed cache path and observed NSIS move it successfully to a 248-character destination under the child-only private temp directory. No manual cache removal was used in that pass.
- The final replacement preserved the existing database file identity, stable profile settings, private configuration and official feed. The helper regenerated 18 backend/UI files, installed the bootstrap and relaunched the app. Backend and frontend returned HTTP 200.
- The actual packaged Electron main process reported a completed, compatible repair, virtualized ordinary-fs ASAR access, physical archive access through the engine, an unset `ELECTRON_RUN_AS_NODE`, and unchanged `process.noAsar`. A separate RunAsNode import/archive check also passed.
- The running official updater hook is active. Its fresh upstream check reports current version 1.4.0; the six-hour check timer and automatic installation policy are installed. The policy prefers idle after a one-minute grace and has a fifteen-minute cap.
- The normal launcher restart preserved the actual UI selection `gpt-business`. The desktop/menu launcher and user Startup shortcut were verified. One watcher remains running with matching process birth and generation ownership; the native lifecycle probe excluded a duplicate, ignored an unrelated live legacy PID, killed only its own child, and recovered a new watcher after that child exited.
- Cached Azure OCR preserved all three scanned PDF pages, Polish text and page markers. PNG/PDF ingestion produced four indexed chunks with local `Xenova/multilingual-e5-small` embeddings of dimension 384. Scoped vector retrieval succeeded; the exact PDF page was recalled at rank 3 by upstream's OR-token lexical search. The test does not claim exact-code top-one ranking.
- A real `gpt-business` chat emitted `read_document` and answered the fixture code and amount correctly. Free LLM returned its expected marker. Audit verdict was `ok`, its guard was known with no pending reset, MCP enforcement was active, US providers were permitted, and the tabular role remained `gemini-4-hydrogen`.
- Final portable suite: **28 tests, 26 passed, 2 Windows-only skips**. Native full suite before the watch-only change: **26/26 passed**; additional native watcher regressions: **2/2 passed**. Six native provisioning checks passed, including repeated protected-DACL provisioning, marker/content preservation and the trailing-separator boundary.
- Four synthetic documents and two synthetic chats across the verification attempts were deleted. Vendor extraction/download staging, test fixtures, UI captures and receiver remnants were removed. The private NSIS directory contains only its ownership marker. Persistent runtime, private configuration, evidence and the independent Node installation remain; no application backup was created.

Independent review cleared the implementation and subsequent runtime, ACL and watcher fixes. Actual UAC elevation was not exercised: the current per-user install did not require it. The exact elevated inner wrapper was tested with a harmless child. Unknown future upstream layouts can still reject an optional recipe or bootstrap; the documented fail-open behavior preserves the newly installed upstream instead of claiming universal future compatibility.
