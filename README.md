# Patron build

Public build and orchestration recipes for the official [Patron upstream](https://github.com/matematicsolutions/patron). Independent homelab project; the deployed application and its configuration are private. No application fork, private deployment data or additional products.

## Principles

- Follow official upstream and its seven MCP connectors.
- Keep deployment reproducible; resolve exact source commits for each image pair.
- Minimum packaging changes: Node 22, native build dependencies and frontend workflow import.
- Web frontend uses the current browser origin for the gateway; desktop and SSR retain upstream URL defaults.
- Runtime provider bases cover OpenAI, Anthropic, Google and OpenRouter. Preserve native API formats, streaming, tool calls and cloud classification; route model aliases and capability-aware fallbacks at the gateway. The shared picker exposes Automatyczny (abonamenty), GPT, Claude Sonnet, Gemini and OpenLLM through native OmniRoute Auto channels. OpenLLM supplies chat titles and the tabular-review default. No global fetch interception.
- Server-mode governance requests carry the current authenticated session. The external Azure ADI bridge provides cloud OCR through `PATRON_OCR_CMD`; Polish/English Tesseract remains an explicit local alternative. Multilingual E5 embeddings remain local.
- Use standard GitHub-hosted runners and WUD on the deployment host. No dedicated updater container.

## Setup

Create ONE **private** Docker Hub repository named `patron` under your Docker Hub account. The workflow verifies that it is private before pushing. This fits Docker Personal's single private repository allowance. Use GitHub repository Settings → Secrets and variables → Actions:

| Type | Name | Value |
|---|---|---|
| Secret | DOCKERHUB_TOKEN | Docker Hub read/write token |
| Secret | NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY | Public/anon Supabase key (never service-role) |
| Variable | DOCKERHUB_USERNAME | Registry namespace |
| Variable | NEXT_PUBLIC_API_BASE_URL | Absolute backend URL for SSR/fallback |
| Variable | NEXT_PUBLIC_SUPABASE_URL | Absolute Supabase URL for SSR/fallback |
| Variable | PUBLISH_IMAGES | true to enable private publishing and hourly source checks |

Frontend variables are compiled into the Next.js bundle. They are not runtime secrets; the public/anon key is stored as an Actions secret to avoid unnecessary logging. Never give the build a service-role or other private Supabase key.

For the web image, `scripts/configure-web-origin.mjs` patches only the temporary build checkout. Browser requests use the page's origin: the backend base is the absolute `${window.location.origin}/backend`, and the Supabase client uses `window.location.origin`. This lets the same image work through a LAN gateway or its HTTPS domain without cross-origin requests. The gateway must serve `/backend/*` and the Supabase routes (`/auth/v1/*`, `/rest/v1/*`, and any enabled storage/realtime routes) on that origin. SSR, non-HTTP contexts and `NEXT_PUBLIC_PATRON_LOCAL_MODE=true` keep the configured URLs and upstream localhost fallbacks. The public Supabase key is unchanged.

The build verifies the actual patched URL modules in 18 cases, covering LAN, HTTPS, SSR and desktop with both source and compiled public environment variables. Each optional overlay runs in an isolated candidate checkout. Incompatible anchors discard that candidate, record a skipped overlay and allow the new upstream source to continue through the local compatibility build. A failed customized build is retried once without optional source overlays; a failed clean upstream build remains a build failure. Production publication requires every source and runtime overlay to pass, verifies the current recipe and actual image reports, and refuses partial or fallback results before pushing images or updating pair state/heartbeat. See the [Docker compatibility policy](overlay/docker/README.md).

The images are `<namespace>/patron:backend-latest` and `<namespace>/patron:frontend-latest`. Immutable-by-convention tags `backend-sha-...` and `frontend-sha-...` identify both images with a common source/build revision. Moving tags are promoted after both images have built and been pushed; tag updates are not atomic. An atomic completed-pair manifest is published only after both digests are available. The scoped WUD command and periodic reconciliation consume that manifest, verify both images and require both replacement health checks, with rollback and interrupted-update recovery. Configure the [automatic paired rollout](overlay/docker/README.md); digest tracking alone does not deploy the pair. Runtime configuration, credentials and database migrations belong to the private deployment.

## Provider configuration (backend runtime)

```dotenv
OPENAI_BASE_URL=http://gateway:20128/v1
ANTHROPIC_BASE_URL=http://gateway:20128
GOOGLE_GEMINI_BASE_URL=http://gateway:20128
OPENROUTER_BASE_URL=http://gateway:20128/v1
OPENAI_API_KEY=<gateway-key>
ANTHROPIC_API_KEY=<gateway-key>
GEMINI_API_KEY=<gateway-key>
OPENROUTER_API_KEY=<gateway-key-if-enabled>
```

OpenAI uses `/v1/responses`; Anthropic SDK appends `/v1/messages`; Google appends `/v1beta/models/...`; OpenRouter uses the gateway's `/v1/chat/completions`. If the variables are absent, official endpoints remain the defaults. Configure routing/model aliases at the gateway, not in Patron. Configured bases apply to all requests for that provider, with operator gateway keys taking precedence over per-user keys. See [provider configuration](docs/provider-configuration.md) for the channel catalog, family-key boundaries and live validation requirements.

Docker transforms a disposable checkout during the build. The [Windows overlay](overlay/windows/README.md) keeps its controller, recipes and private configuration outside the installation, then regenerates compatible changes against the newly installed official resources. It preserves the official updater/feed and installer; it never copies an old compiled backend over a new release.

## Build

Run `bash scripts/build.sh` on amd64 Linux with Docker, Git, Node and Bash. Hourly source checks skip the large build when the source/configuration fingerprint is unchanged. Without publishing enabled, harmless dummy frontend settings are used. The Actions summary contains the source revisions; no public release of application images or source archives is required for the private deployment. Upstream retains its AGPL-3.0-only license and notices; the seven connectors retain their own licenses.

See [tasks](tasks/README.md).

See [storage and retrieval](docs/storage-and-retrieval.md) for private S3 I/O,
public signed downloads and the persistent local retrieval index used in server
mode, and the [external OCR guide](overlay/ocr/README.md) for the shared Azure
bridge, cache and page ledger. The [update-overlay plan](docs/superpowers/plans/2026-11-29-patron-update-overlay-hardgate.md)
describes the automatic update requirements. The [verification report](docs/update-hardgate-verification-2026-11-29.md)
records implementation evidence and live acceptance status. The earlier
[deployment repair plan](docs/superpowers/plans/2026-11-29-patron-deployment-parity.md)
and [Windows maintenance report](docs/windows-verification-2026-11-29.md) are historical.
