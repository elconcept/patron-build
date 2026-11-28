# Patron build

Public build and orchestration recipes for the official [Patron upstream](https://github.com/matematicsolutions/patron). Independent homelab project; the deployed application and its configuration are private. No application fork, private deployment data or additional products.

## Principles

- Follow official upstream and its seven MCP connectors.
- Keep deployment reproducible; resolve exact source commits for each image pair.
- Minimum packaging changes: Node 22, native build dependencies and frontend workflow import.
- Required minimal provider compatibility: runtime `OPENAI_BASE_URL` and `ANTHROPIC_BASE_URL`. Preserve upstream API formats, model IDs, streaming, tool calls and provider logic. No global fetch interception.
- Use standard GitHub-hosted runners and WUD on the deployment host. No dedicated updater container.

## Setup

Create ONE **private** Docker Hub repository named `patron` under your Docker Hub account. The workflow verifies that it is private before pushing. This fits Docker Personal's single private repository allowance. Use GitHub repository Settings → Secrets and variables → Actions:

| Type | Name | Value |
|---|---|---|
| Secret | DOCKERHUB_TOKEN | Docker Hub read/write token |
| Secret | NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY | Public/anon Supabase key (never service-role) |
| Variable | DOCKERHUB_USERNAME | Registry namespace |
| Variable | NEXT_PUBLIC_API_BASE_URL | Browser-facing backend URL |
| Variable | NEXT_PUBLIC_SUPABASE_URL | Browser-facing Supabase URL |
| Variable | PUBLISH_IMAGES | true to enable private publishing and daily builds |

Frontend variables are compiled into the Next.js bundle. They are not runtime secrets; the public/anon key is stored as an Actions secret to avoid unnecessary logging. Never give the build a service-role or other private Supabase key.

The images are `<namespace>/patron:backend-latest` and `<namespace>/patron:frontend-latest`. Immutable-by-convention tags `backend-sha-...` and `frontend-sha-...` identify both images with a common source/build revision. Moving tags are promoted after both images have built and been pushed; tag updates are not atomic. Use WUD digest tracking for these exact tags. Runtime configuration, credentials and database migrations belong to the private deployment.

## Provider configuration (backend runtime)

```dotenv
OPENAI_BASE_URL=http://gateway:20128/v1
ANTHROPIC_BASE_URL=http://gateway:20128
OPENAI_API_KEY=<gateway-key>
ANTHROPIC_API_KEY=<gateway-key>
```

OpenAI uses `/v1/responses`; Anthropic SDK appends `/v1/messages`. If the variables are absent, official endpoints remain the defaults. Configure any required routing/model aliases at the gateway, not in Patron. The patch is applied only to a temporary checkout during the build; review it if upstream changes these provider implementations.

## Build

Run `bash scripts/build.sh` on amd64 Linux with Docker, Git, Node and Bash. Without publishing enabled, harmless dummy frontend settings are used. The Actions summary contains the source revisions; no public release of application images or source archives is required for the private deployment. Upstream retains its AGPL-3.0-only license and notices; the seven connectors retain their own licenses.

See [tasks](tasks/README.md).
