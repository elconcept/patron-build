# Persistent Windows overlay

## Requirement and selected approach

Keep the official GitHub feed, electron-updater download/integrity checks and NSIS installer. The previous one-time desktop 1.4.0 payload is insufficient: the next upstream installer replaces its patched resources and private environment file.

The approved design uses a persistent, user-scoped directory outside the installation, a minimal reproducible `app.asar` bootstrap, an external update supervisor, and a normal launcher/watch process. Rebuilding a downstream installer/feed was considered but changes the upstream delivery path. A watcher alone was rejected for the automatic-update path because the installer could launch an unmodified app before repair. No IFEO, machine-wide interception or signature bypass is allowed.

## Boundaries

- Runtime: installed Node 24, independently installed outside Patron resources.
- Persistent home: `%LOCALAPPDATA%\PatronOverlay`; private `overlay.env` and public local `config.json` stay here. The repository contains no credentials or machine-specific values.
- Installer temp: a stable directory outside the application, `%USERPROFILE%\.ptu` by default, with an ownership marker and a protected installing-user/SYSTEM DACL. Only the installer process tree receives the `TEMP`/`TMP` override; the elevated wrapper sets it before spawning the official installer. The short prefix avoids NSIS extending installed route-cache paths beyond `MAX_PATH` during `old-install` relocation in the tested standard layout. Add no per-update suffix, leave extracted-subdirectory cleanup to NSIS, and preserve the parent and Windows user/machine environment. Custom paths require their own relocation-length check.
- Bootstrap: one tagged statement at the start of the current upstream main module; all original main-module content is retained. ASAR entry offsets/integrity are regenerated. No old ASAR/backend snapshot is retained.
- Backend/UI overlays: contextual transformations against the files currently installed by upstream, generated from the source recipes. No version gate and no whole old compiled modules copied onto a new version. Preflight all linked edits before writing. Preserve unrelated upstream changes.
- If optional backend/UI contextual compatibility fails, start the newly installed upstream version, retain the minimal updater bootstrap when supported, record an explicit incompatibility status, and do not write a partial feature overlay. If bootstrap preflight cannot support the new main-module/ASAR layout, leave resources unchanged, report `bootstrapInstalled:false` and preserve the original upstream updater behavior. Unknown future upstream compatibility is not guaranteed.
- Private environment is parsed as data and injected only into the backend spawn, after upstream defaults. In particular `PATRON_OCR_CMD` can select the independently maintained OCR relay. User DB paths, instance identity and Electron process controls are not overridable through this environment file.

## Update lifecycle

1. Upstream keeps its normal initial update check. The bootstrap additionally checks every six hours while running.
2. A downloaded release schedules installation automatically after a minimum one-minute delay, preferring at least one minute of system idle. A fifteen-minute grace cap permits installation even if the system remains active. The existing confirmation dialog is superseded only for `update-downloaded`; unrelated updater events retain their normal behavior.
3. At the updater's installer-spawn boundary, launch an external Node helper. Preserve the verified downloaded installer and expected SHA-512. The helper validates that checksum again and waits for the old main process to exit.
4. Run the official installer with its original arguments, adding `/S` and removing `--force-run`; retain update, package and install-directory arguments. Do not replace or modify the installer executable.
5. After successful installer completion, read the NEW ASAR/version, regenerate compatible resource overlays, reinstall the bootstrap where supported and refresh the known app shortcuts. Relaunch only when the original updater requested it; optional repair or shortcut failure must not block that relaunch after a successful official install.
6. A user-logon watcher and launcher cover normal startup and manual installation replacement. They wait for stable resources, serialize with the update helper, and restart only this installation if a running manually replaced app requires repair. A manually launched third-party installer outside the controlled update boundary can briefly start an unmodified process before detection; that limitation must remain explicit.

## State, privacy and cleanup

Keep a bounded local status/log containing upstream version, overlay revision, compatibility, check/download/install state and sanitized errors. Never log environment values, installer command-line secrets or document data. Serialize writers with a process-owned lock. Only invalidate Electron `Cache` and `Code Cache` after resource changes. Preserve database, sessions, local storage, document storage and other apps. No backups are created.

## Acceptance

- Official feed metadata remains unchanged and installer bytes are checksum-verified.
- Bootstrap injection is idempotent and preserves every unrelated ASAR file.
- Replacement with pristine official resources automatically regenerates the overlay.
- A simulated newer upstream change outside patch contexts is retained; an incompatible optional change causes no partial overlay and no downgrade.
- The update helper uses the genuine installer boundary, suppresses premature forced launch, honors exit codes and relaunch intent, and keeps private configuration outside replacement directories.
- Six-hour checks, the idle preference and the maximum grace period are exercised with a deterministic clock/updater fixture.
- Real Windows health, model selection, gateway routing and document OCR remain functional after replacement/recovery.
