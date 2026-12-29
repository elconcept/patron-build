#!/usr/bin/env bash
# Build exactly the two upstream Compose targets. Never start the stack.
set -euo pipefail

node --input-type=module -e 'import {publicConfig} from "./tools/public-config.mjs"; publicConfig(process.env)'
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
node tools/guard.mjs "$work/patron"
bash tools/bundle.sh "$work/patron"
(
  cd "$work/patron"
  # Compose requires the env file for the backend. The build only consumes
  # three public values through interpolation, never runtime credentials.
  touch .env.docker
  env -i PATH="$PATH" HOME="$HOME" \
    NEXT_PUBLIC_API_BASE_URL="$NEXT_PUBLIC_API_BASE_URL" \
    NEXT_PUBLIC_SUPABASE_URL="$NEXT_PUBLIC_SUPABASE_URL" \
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY="$NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY" \
    SUPABASE_SECRET_KEY= docker compose -p patron-build -f docker-compose.yml \
      --env-file .env.docker --progress plain build backend frontend
)
# The build contexts are large and no longer needed by the image tests.
rm -rf -- "$work"
trap - EXIT
bash tools/smoke.sh
