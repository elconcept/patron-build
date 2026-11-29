# Patron: automatic upstream updates and reproducible overlays

## Goal and authorization

Keep both test deployments automatically following official upstream releases/patches. Local behavior is an external, reproducible overlay, never a long-lived upstream source fork. The operator authorized implementation and redeployment without additional approval or backups. Credentials and the operator's private Azure skill are excluded from this repository.

**Status: implemented and accepted on 2026-11-29.** The [verification report](../../update-hardgate-verification-2026-11-29.md) records the natural-timer Docker rollout and WUD restart, two genuine Windows official-installer replacements, preserved configuration and updater behavior, Business/Free LLM routing, and post-update OCR/retrieval checks. The [Windows evidence](../../../overlay/windows/verification-2026-11-29.json) includes the final normal launcher restart and persisted Business selection. The initial defects below describe the starting state, not the current deployment.

## Verified starting defects

- Windows uses the official GitHub feed and unmodified electron-updater, but maintenance edits and provider configuration are inside the installer-managed resources tree. There is no automatic reapplication after an update. The existing version-pinned maintenance payload is insufficient.
- Docker images are rebuilt from upstream HEAD daily. WUD only notifies; the deployed Portainer stack has no auto-update configuration. Strict overlay drift can abort a build before a newer upstream image is published.
- The current OpenRouter picker and fallback include paid models. The desired replacement is one `Free LLM` choice backed by a gateway-owned free-only combo.
- The configured GPT Web Gateway ignores exact model IDs. Its mode-based browser contract must not be represented as exact Codex model equivalence.

## Design

### Windows

Store overlay recipes, runtime configuration and state outside the installation. A minimal reproducible app bootstrap loads that configuration and integrates with the official updater without replacing its feed, integrity verification or installer. At the verified NSIS spawn boundary, a persistent helper installs silently without premature relaunch, derives patches from the new files, reapplies the bootstrap, and then relaunches. A normal-launch wrapper and periodic installation watcher cover restarts and externally installed releases. Never copy old compiled application modules over a new release. Record bootstrap compatibility and compatibility of the atomic backend/UI bundle; an incompatible optional overlay must not freeze upstream installation.

### Docker

Keep builds in disposable upstream checkouts. Run overlays through an orchestrator that records applicability, validates successful patches and can produce clean-upstream artifacts when an optional overlay has drifted. Publish matching backend/frontend versions as one verified pair. A scoped automatic reconciler checks the published pair, updates only Patron through the existing Docker/Portainer boundary and verifies health. Persist configuration, caches and overlay runtime files separately from images. Preserve explicit evidence when an overlay was skipped.

### Model routing

Patron exposes native/provider-classified model identifiers; OmniRoute owns connection selection and fallbacks. OpenAI uses verified Business/team Codex connections. The GPT Web Gateway fallback is mode-based and must have its actual workspace and supported request contract verified. It must not silently substitute the unrelated Plus connection or claim exact Work-only model fidelity.

OpenRouter exposes exactly one `Free LLM` entry. A gateway combo contains only models verified free for the configured provider and orders compatible candidates by a documented quality heuristic. Refresh the eligible catalogue automatically. Never use a paid fallback if free capacity is exhausted.

### OCR

Use the existing external `PATRON_OCR_CMD` contract. A generic Node relay sends input to a private Azure ADI service. Windows keeps the relay outside application resources; Docker packages it reproducibly without changing upstream backend source. The service imports the operator's unmodified private skill and hardcoded credentials into its own Docker volume from a private Portainer deployment payload. No Azure credentials or private skill code enter public recipes or application images. Both deployments share a serialized queue, content-addressed cache and conservative monthly submission ledger. PDF inputs retain physical two-page chunks and original-page markers; images are embedded losslessly in PDF before invoking the skill. The engine is explicitly cloud OCR; Tesseract remains an available local configuration rather than a silent fallback. Only synthetic documents are needed for acceptance tests.

Provisioning decision: a proposed root helper with broad host bind mounts was rejected by automatic approval review. Synology file creation also required an unsupported confirmation form. The deployed alternative is a dedicated official Python image running as an unprivileged user, a read-only root filesystem, no host binds, and only its own Docker volume. It does not write to the refused host file paths.

## Implementation sequence

1. Verify official updater, gateway and Azure contracts; inspect actual running installations.
2. Add failing tests for update replacement/reapplication, overlay drift, paired image rollout, free-only routing and OCR cache/page mapping.
3. Implement the independent Windows, Docker and gateway workstreams.
4. Implement and deploy the external OCR service and relay; keep private skill/configuration outside update-managed directories.
5. Update the shared model picker and migration aliases to the agreed gateway contract.
6. Deploy and exercise a real installation/redeployment cycle, then verify configuration, UI, provider calls, OCR and retrieval after restart.
7. Publish a precise verification record: installed versions, update triggers, compatibility state, test evidence and any remaining upstream/proxy limitations.

## Acceptance gates

- Official upstream update discovery and validated installer/image acquisition work.
- Replacing update-managed application files does not remove persistent configuration or prevent the new version starting.
- Compatible overlays are regenerated from the new release automatically, including after restart.
- Unknown future incompatibility is visible and does not silently freeze updates or deploy old compiled files.
- Docker uses a matched backend/frontend pair with an active automatic deployment trigger.
- Only one OpenRouter choice is visible and its fallback cannot consume paid inference.
- Business Codex and the actual GPT Web Gateway are tested separately and as a fallback where the proxy supports the request.
- Azure recognizes synthetic PDF and image inputs; repeated content uses cache; source page numbering and F0 boundaries are verified; ingestion and read_document remain functional.
- No secrets, private attachment content or user documents are published.

No finite test can guarantee compatibility with every unknown future upstream change. The hardgate is verified through concrete update replay, isolation and non-blocking compatibility handling, with that limitation stated explicitly.
