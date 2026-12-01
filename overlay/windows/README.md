# Persistent Windows overlay

This directory contains the Windows lifecycle implementation. It uses the official installed Patron and its official `electron-updater` feed. It does not publish a replacement installer or copy a frozen backend onto subsequent releases.

## What persists

`%LOCALAPPDATA%\PatronOverlay` contains the runtime, contextual recipes, `config.json`, private `overlay.env`, and bounded `status.json` / `overlay.log`. The independently installed Node runtime must remain available. The OCR relay is copied from `../ocr/relay.cjs` into `ocr/relay.cjs` here; its service URL and service token belong only in the private environment file.

The installed `app.asar` has one tagged loader statement. The rest of the upstream main module remains intact. At startup this loader checks the current resources, loads private environment values only into the backend spawn after upstream defaults, and connects the external update helper to the official updater.

Concurrent startup, watcher and update operations use a process lease with PID, process creation time and a unique generation token. A user-session Windows named mutex protects the short claim/recovery/release sections. A crashed process or a reused PID can therefore be recovered without two claimants deleting each other's live ownership. Portable Linux verification uses `flock` for the equivalent short section.

## Install and operate

Run `install.ps1` under the current desktop user after installing official Patron and Node. Its default paths match the official per-user installation. Explicit `-InstallRoot`, `-OverlayHome`, `-UserData`, and `-NodePath` are supported. The script protects the external directory, migrates recognized provider/OCR configuration out of `resources/backend/.env`, installs a normal launcher and a user Startup shortcut for the watcher, repairs the stopped app, and starts it again.

The script creates no backups. Migration refuses unknown legacy configuration names rather than deleting them. It removes only Electron `Cache` and `Code Cache` after resource changes and only in an identified Patron profile; sessions, database, document storage and local storage remain intact.

Use the external Node runtime with these commands:

```text
node controller.cjs status
node controller.cjs start
node controller.cjs apply
node controller.cjs watch
```

`apply` requires this installation to be stopped. `start` and the normal shortcuts arrange startup automatically. The controller `update` command is an internal handoff from the official updater, with the downloaded installer's expected SHA-512 and original update arguments.

## Update the external overlay itself

The official updater and the external watcher do **not** poll this recipe repository or download new overlay packages. The six-hour check described below is for official Patron releases. Publishing a recipe commit therefore does not update an already installed Windows controller. A changed gateway policy can benefit existing clients immediately, while changed client code requires delivery of a new package.

Extract the complete reviewed package into a separate directory and run this command there, under the same desktop user as the existing installation:

```powershell
node .\overlay\windows\upgrade.cjs
```

For a nondefault external directory, pass its absolute path as the second argument. The helper loads the existing `config.json`; it does not replace that file or `overlay.env`. Keep `overlay/windows` and `overlay/ocr` together in the extracted package.

The helper takes the existing resource-operation lease and preflights the installed backend, both minified UI copies and the ASAR bootstrap. An active updater or incompatible resource tree stops the upgrade before replacing files. It stops only the watcher identified by the stored PID, process creation time, executable path and exact controller command, then holds the watcher lease during replacement. This prevents a second watcher from loading a mixture of old and new modules. The helper stops this Patron installation, atomically replaces each public runtime file, applies the new recipes, and relaunches Patron and a fresh watcher. It observes the spawned application PID, exact installation path and stable process creation time before reporting that launch.

For a failed replacement, only the public runtime files and exact planned resource edits have in-memory recovery snapshots. The helper first verifies that every affected file still contains either its original bytes or this attempt's planned bytes. It then restores that bounded set under both leases before restarting the original application. There are no persistent backup modules, profile snapshots or reinstalls of an older official release. An external edit or a restoration I/O error prevents automatic restart and returns an explicit failure, rather than starting a watcher against a mixed recipe. Observing an application process is not a substitute for the live model/document acceptance checks below.

Run the staged helper rather than copying controller files over a running watcher or reusing an old watch process. Node caches imported modules for the process lifetime. The new recipe includes `catalog.cjs`, so a complete package is required.

For authenticated HTTP MCP connections, an operator may put a value such as `PATRON_MCP_AUTHORIZATION="Bearer <operator-token>"` in the private `overlay.env` and refer to it through `headerEnv` in that server's MCP configuration. The value is loaded only into the backend process. The private file accepts the explicit `PATRON_MCP_` namespace; unrelated process-control and profile variables remain excluded. Literal per-server `headers` remain supported. No credential belongs in this public package.

## Automatic upstream updates

The original initial check, GitHub channel selection, download and configured installer checks remain upstream-owned. A six-hour timer also checks while the app stays open. Download completion schedules automatic application after at least one minute, preferring at least one minute of system idle; a fifteen-minute grace limit prevents indefinite deferral. These timers do not introduce a confirmation dialog.

At the existing installer-spawn boundary, an independent helper rechecks the verified checksum, waits for the old app to exit, and runs the original installer silently. It removes `--force-run` so that the new app cannot start before repair, preserves `/D` as the final argument and retains web-package metadata where available. On success, it reads the newly installed files, regenerates compatible customizations and the bootstrap where supported, restores launcher shortcuts, and relaunches when requested. Optional repair or shortcut failure does not prevent the successfully installed upstream app from relaunching. A failed installer does not trigger resource patching or a success report.

Only the installer process tree receives `TEMP` and `TMP` pointing to a stable private directory, `%USERPROFILE%\.ptu` by default (`install.ps1 -InstallerTemp` can override it). The elevated branch sets these values inside its wrapper before starting the official installer; the parent process and Windows user/machine environment remain unchanged. NSIS relocates existing files into its temporary `old-install` tree, where a longer prefix can push a valid installed route-cache path beyond `MAX_PATH`. The helper adds no per-update directory suffix. Provisioning validates an ownership marker and restricts the directory to the installing user and SYSTEM; NSIS manages its own extracted subdirectories. The length regression covers the standard per-user installation layout. Custom paths must leave room for NSIS's plugin-directory and `old-install` components.

The current official Windows release is unsigned and does not configure a publisher name. This implementation preserves the upstream feed and SHA-512 checks; it does not claim an Authenticode publisher guarantee that upstream does not supply.

## Compatibility and limits

The backend changes are contextual transformations generated by `generate-recipes.cjs` from independent pristine/configured compilations of the same source revision. A release number is not a compatibility gate. Unrelated changes in new upstream files are preserved. Backend and UI transformations are all preflighted, including JavaScript syntax, before optional edits are written.

For an identified previous overlay, the recipe records its configured hash and reversible contextual changes. The engine first verifies that exact hash, reverses those changes in memory, verifies the pristine hash, and applies the current recipe. This also removes retired customizations. It never writes a stored old module back to the installation. Unrecognized edits retain the normal contextual preflight and cannot authorize this upgrade path.

If an optional backend/UI transformation is incompatible, the new upstream files are retained, optional transformations are skipped, and status records the incompatibility. The bootstrap remains available only when the new main-module/ASAR layout supports it. If bootstrap preflight fails, no resource edits are written, status records `bootstrapInstalled:false`, and the newly installed app starts with its original updater behavior. The additional checks and installer handoff require a compatible bootstrap. This is not a guarantee that arbitrary future upstream internals will accept the current recipes. If the updater's integration interface itself changes, the original updater is delegated to and the external watcher provides best-effort repair.

A user-scoped watcher covers manual installation replacement and restores overwritten shortcuts. It waits for stable resources, respects the controller lock, and avoids known running Patron installer names. An independently launched or renamed manual installer may briefly start an unmodified app before detection. No machine-wide interception, IFEO setting, signature bypass, old-version restoration or database replacement is used.

## Verification

Run `node --test overlay/windows/*.test.cjs` from the build repository. `verify-replacement.cjs EXTRACTED_OFFICIAL_ROOT FRESH_SCRATCH` uses pristine resources extracted from the checksum-verified official installer. It tests actual file replacement, automatic regeneration, a compatible simulated future version, incompatible new files without partial optional changes, unchanged official feed, persistent private configuration, and profile preservation.

`verify-recipe-upgrade.cjs PRISTINE_ROOT CONFIGURED_ROOT PREVIOUS_RECIPE_JSON` compares every patched backend byte with an independently configured compilation. It covers both pristine and previous-overlay starting states with LF and CRLF, and requires the second application to make no changes. Generate recipes with `generate-recipes.cjs PRISTINE_ROOT CONFIGURED_ROOT OUTPUT_JSON PREVIOUS_RECIPE_JSON` so supported previous overlay hashes remain available.

After a local upgrade, check `node "$env:LOCALAPPDATA\PatronOverlay\controller.cjs" status` and verify the intended revision, `compatible:true`, and the application startup record. Then exercise all five choices in ordinary chat and a project/document conversation, including an actual tool roundtrip and an authorized MCP call. Check a denied project operation as well: its existing explanation must be visible. A `ready` recipe status proves resource compatibility; it does not prove that the configured gateway accounts can serve a model or that a document operation completed.

The verification fixture is disposable and contains no user documents or credentials. A separate live installer/restart test is required to establish the installed Windows behavior; passing fixture tests alone does not establish live success.
