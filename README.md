# Patron Docker builds

Unofficial, independent container packaging for [Patron](https://github.com/matematicsolutions/patron). This is not a fork of Patron and contains no private deployment configuration or application modifications.

## What gets built

The build checks out the public upstream Patron and its seven public MCP repositories at exact commits, compiles the MCP connectors, uses upstream's bundle script, then builds the backend and frontend. The only Dockerfile adjustments are packaging compatibility: Node 22, native build dependencies and the frontend's cross-directory import of the upstream builtin workflows. No provider adapter or grounding extension is included.

The [Build](.github/workflows/build.yml) workflow runs on standard GitHub-hosted Linux runners, can be triggered manually, and checks upstream daily once publishing is enabled. Both images use a shared immutable build tag derived from the source revisions, recipe commit and public frontend configuration. The moving latest tags are promoted only after both images build and are pushed successfully. Independent registry tag updates are not atomic.

## Registry setup

Configure repository **Settings → Secrets and variables → Actions**:

| Type | Name | Purpose |
|---|---|---|
| Secret | DOCKERHUB_TOKEN | Docker Hub write token |
| Variable | DOCKERHUB_USERNAME | Docker Hub namespace/account |
| Variable | NEXT_PUBLIC_API_BASE_URL | Browser-visible backend URL |
| Variable | NEXT_PUBLIC_SUPABASE_URL | Browser-visible Supabase URL |
| Variable | NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY | Browser-visible publishable/anon key ONLY |
| Variable | PUBLISH_IMAGES | Set to true to publish and enable scheduled builds |

These frontend values are compiled into Next.js and become publicly readable in a published image. Use only intentionally public values, never a service-role key or secret. With publishing disabled, the workflow uses harmless dummy frontend values and builds without pushing. Generic, runtime-configurable frontend packaging is not implemented.

Images: `<namespace>/patron-backend:<build-tag>` and `<namespace>/patron-frontend:<build-tag>`. Both also get `latest` after a successful pair build. The registry account must permit creating/pushing the two repositories. On a homelab, use WUD to follow these images; keep runtime environment and Compose private. Database migrations remain the upstream deployment responsibility. Do not deploy a dry-run image.

## Source and license

Patron is AGPL-3.0-only; see its [LICENSE](https://github.com/matematicsolutions/patron/blob/main/LICENSE) and [NOTICE](https://github.com/matematicsolutions/patron/blob/main/NOTICE). Its seven MCP connectors are separate MIT-licensed upstream repositories. Each published build has a source release with the exact public source archives, source lock and build recipe; image labels link to that release. This project is independent of the upstream authors.

## Rebuild locally

Run `bash scripts/build.sh` on an amd64 Linux host with Docker, Git and Bash. Defaults are dry-run images with dummy browser settings. Set the three browser variables above for a deployment-specific build. See [tasks](tasks/README.md) for the minimal remaining rollout sequence.
