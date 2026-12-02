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

### Upgrade an existing external overlay

Extract the complete public overlay package into a separate directory. Under the same Windows desktop user, run its staged helper:

```powershell
node .\overlay\windows\upgrade.cjs
```

The optional first argument is the existing overlay home, defaulting to `%LOCALAPPDATA%\PatronOverlay`. The helper reads that home's existing `config.json`, takes the resource lease, and verifies every backend/UI transformation and the bootstrap before stopping processes. It stops only the verified watcher process generation, takes the watcher lease, and then stops the configured Patron installation. While holding both leases, it replaces the listed public runtime files, repairs the installed resources and verifies the relaunched process identity. It starts a fresh watcher after releasing the leases. It never copies private `overlay.env`, configuration, the Patron profile or documents from the staged package.

Only the exact public runtime and resource files in the preflight plan are held in memory for recovery. This includes chunks changed only by a translated title hint. If replacement or restart fails, the helper restores those files while both leases remain held. An unrelated change to a planned file blocks restoration and automatic restart rather than overwriting that change. A successful helper result establishes the observed process launch; it does not replace checking a real document conversation and authenticated MCP operation in the desktop app.

The native Auto recipe `6c9d7c9f81eeb710` has been compared byte-for-byte against independent backend compilations at upstream `66055857`. All 19 modules match from pristine resources and from recipes `58245a480cb9835f`, `646041035d39314c` and `7660b8f62572be04`, with both LF and CRLF inputs. Repeating each transformation makes no changes. The oldest recipe's additional migration variants require the exact whole-module SHA-256 after line-ending normalization, contextual matches, the final configured digest and valid JavaScript. An unknown modified historical module is rejected before any resources are written. This establishes compatibility with these known inputs; it is not a guarantee for every earlier overlay. Keep the existing application running and collect its overlay status if preflight rejects the installed resources; do not copy staged runtime files over them manually.

Private MCP header values can be supplied in the existing `overlay.env` with names such as `PATRON_MCP_AUTHORIZATION`. Use that name in a server's `headerEnv` map and include the complete value (for example `Bearer ...`). The overlay imports only its explicit private-key allowlist plus `PATRON_OCR_*` and `PATRON_MCP_*`; an arbitrary name such as `DOCUMENT_MCP_AUTHORIZATION` must instead already exist in the backend process environment. This transport authentication does not bypass connector approval or tool policy. See [the MCP configuration reference](../../docs/mcp-decisions-and-servers.md).

## Automatic upstream updates

The original initial check, GitHub channel selection, download and configured installer checks remain upstream-owned. A six-hour timer also checks while the app stays open. Download completion schedules automatic application after at least one minute, preferring at least one minute of system idle; a fifteen-minute grace limit prevents indefinite deferral. These timers do not introduce a confirmation dialog.

At the existing installer-spawn boundary, an independent helper rechecks the verified checksum, waits for the old app to exit, and runs the original installer silently. It removes `--force-run` so that the new app cannot start before repair, preserves `/D` as the final argument and retains web-package metadata where available. On success, it reads the newly installed files, regenerates compatible customizations and the bootstrap where supported, restores launcher shortcuts, and relaunches when requested. Optional repair or shortcut failure does not prevent the successfully installed upstream app from relaunching. A failed installer does not trigger resource patching or a success report.

Only the installer process tree receives `TEMP` and `TMP` pointing to a stable private directory, `%USERPROFILE%\.ptu` by default (`install.ps1 -InstallerTemp` can override it). The elevated branch sets these values inside its wrapper before starting the official installer; the parent process and Windows user/machine environment remain unchanged. NSIS relocates existing files into its temporary `old-install` tree, where a longer prefix can push a valid installed route-cache path beyond `MAX_PATH`. The helper adds no per-update directory suffix. Provisioning validates an ownership marker and restricts the directory to the installing user and SYSTEM; NSIS manages its own extracted subdirectories. The length regression covers the standard per-user installation layout. Custom paths must leave room for NSIS's plugin-directory and `old-install` components.

The current official Windows release is unsigned and does not configure a publisher name. This implementation preserves the upstream feed and SHA-512 checks; it does not claim an Authenticode publisher guarantee that upstream does not supply.

## Compatibility and limits

The backend changes are contextual transformations generated by `generate-recipes.cjs` from independent pristine/configured compilations of the same source revision. A release number is not a compatibility gate. Unrelated changes in new upstream files are preserved. Backend and UI transformations are all preflighted, including JavaScript syntax, before optional edits are written.

For `66055857`, compile `backend` (`npm ci && npm run build`) in two independent upstream checkouts. In the configured checkout first apply the complete source-overlay registry and require every overlay to succeed. Generate the pristine and in-place upgrade recipes together, then compare the resulting modules to both compilations:

```sh
node overlay/docker/apply-overlays.mjs "$CONFIGURED" "$SCRATCH/source-overlays.json"
# Compile both checkouts after applying the configured source overlays.
# Save the previous recipe and any additional known historical recipes first.
node overlay/windows/generate-recipes.cjs "$PRISTINE" "$CONFIGURED" "$SCRATCH/previous.json" overlay/windows/recipes.json
node overlay/windows/verify-recipe-upgrade.cjs "$PRISTINE" "$CONFIGURED" "$SCRATCH/previous.json"
```

The generator accepts additional historical recipe JSON paths after its output path. Each supplied recipe is first checked against the independently compiled pristine modules. Only exact historical inputs requiring an additional migration receive `upgradeVariants`, with their source recipe revision recorded. Pass the same historical files to the verifier to check their LF/CRLF outputs and idempotence. Existing contextual `hunks` and `upgradeHunks` remain supported for compatible upstream changes.

`catalog.cjs` drives both desktop pickers (SSR and browser) and Docker source generation. Exactly five cloud choices are visible: Automatyczny (abonamenty), GPT, Claude, Gemini and OpenLLM. Automatic is first and the default; OpenLLM is also the title and tabular default. Credential family is separate from protocol: Gemini keeps its Gemini key while using Responses at an explicitly configured compatible gateway. Both historical version IDs and the `patron-*` IDs migrate to the appropriate family without manufacturing a reasoning effort. Ollama IDs remain usable locally. See [the provider configuration reference](../../docs/provider-configuration.md).

If an optional backend/UI transformation is incompatible, the new upstream files are retained, optional transformations are skipped, and status records the incompatibility. The bootstrap remains available only when the new main-module/ASAR layout supports it. If bootstrap preflight fails, no resource edits are written, status records `bootstrapInstalled:false`, and the newly installed app starts with its original updater behavior. The additional checks and installer handoff require a compatible bootstrap. This is not a guarantee that arbitrary future upstream internals will accept the current recipes. If the updater's integration interface itself changes, the original updater is delegated to and the external watcher provides best-effort repair.

A user-scoped watcher covers manual installation replacement and restores overwritten shortcuts. It waits for stable resources, respects the controller lock, and avoids known running Patron installer names. An independently launched or renamed manual installer may briefly start an unmodified app before detection. No machine-wide interception, IFEO setting, signature bypass, old-version restoration or database replacement is used.

## Verification

Run `node --test overlay/windows/*.test.cjs` from the build repository. `verify-replacement.cjs EXTRACTED_OFFICIAL_ROOT FRESH_SCRATCH` uses pristine resources extracted from the checksum-verified official installer. It tests actual file replacement, automatic regeneration, a compatible simulated future version, incompatible new files without partial optional changes, unchanged official feed, persistent private configuration, and profile preservation.

Pass the previous release's `overlay/windows` source directory as an optional third argument to `verify-replacement.cjs` to compare an in-place upgrade against a fresh repair byte-for-byte.

The verification fixture is disposable and contains no user documents or credentials. A separate live installer/restart test is required to establish the installed Windows behavior; passing fixture tests alone does not establish live success.
