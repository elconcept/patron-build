#!/usr/bin/env bash
# One isolated image-pair attempt. The caller may retry from pristine upstream.
set -euo pipefail
base=$1
recipe_root=$2
out=$3
namespace=$4
tag=$5
upstream_sha=$6
mode=$7
build_backend=${PATRON_BUILD_BACKEND:-true}
build_frontend=${PATRON_BUILD_FRONTEND:-true}

bash "$recipe_root/scripts/prepare-dockerfiles.sh" "$base"
node "$recipe_root/overlay/docker/apply-overlays.mjs" "$base" "$out/runtime-overlays.json" runtime

# Package the external, public relay without placing private OCR settings in images.
if [[ -f "$recipe_root/overlay/ocr/relay.cjs" ]]; then
  mkdir -p "$base/backend/overlay/ocr"
  cp "$recipe_root/overlay/ocr/relay.cjs" "$base/backend/overlay/ocr/relay.cjs"
  python3 - "$base/backend/Dockerfile.build" <<'PY'
from pathlib import Path
import sys
p=Path(sys.argv[1])
text=p.read_text()
line='COPY overlay/ocr/relay.cjs /app/overlay/ocr/relay.cjs'
if line not in text:
    anchor='USER patron'
    if anchor in text:
        text=text.replace(anchor,line+'\n'+anchor,1)
    else:
        text+='\n'+line+'\n'
p.write_text(text)
PY
fi

node --input-type=module - "$out" "$mode" <<'JS'
import fs from 'node:fs';
import path from 'node:path';
const [out, mode] = process.argv.slice(2);
const source = JSON.parse(fs.readFileSync(path.join(out,'source-overlays.json'),'utf8'));
const runtime = JSON.parse(fs.readFileSync(path.join(out,'runtime-overlays.json'),'utf8'));
const overlays = [...source.overlays,...runtime.overlays];
const report = {schemaVersion:1,mode:mode==='upstream-fallback'?'upstream-fallback':overlays.some(x=>x.status==='skipped')?'partial':'complete',overlays};
fs.writeFileSync(path.join(out,'overlays.json'),JSON.stringify(report,null,2)+'\n');
JS
overlay_mode=$(node -p 'JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).mode' "$out/overlays.json")
cp "$out/overlays.json" "$base/backend/overlay-status.json"
# Frontend uses the whole checkout as its Docker context.
cp "$out/overlays.json" "$base/overlay-status.json"
printf '\nCOPY overlay-status.json /app/overlay-status.json\n' >> "$base/backend/Dockerfile.build"
printf '\nCOPY overlay-status.json /app/overlay-status.json\n' >> "$base/frontend/Dockerfile.build"

backend="$namespace/patron:backend-$tag"
frontend="$namespace/patron:frontend-$tag"
labels=(--label "org.opencontainers.image.source=https://github.com/matematicsolutions/patron"
 --label "org.opencontainers.image.revision=$upstream_sha"
 --label "org.opencontainers.image.version=$tag"
 --label "org.opencontainers.image.licenses=AGPL-3.0-only"
 --label "org.opencontainers.image.url=https://github.com/${SOURCE_REPOSITORY:-elconcept/patron-build}"
 --label "io.patron.overlay.mode=$overlay_mode")

# Baseline entry points are required even when optional features have drifted.
if [[ $build_backend == true ]]; then
  cp "$out/postgres-release.json" "$base/backend/patron-postgres-release.json"
  printf '\nCOPY patron-postgres-release.json /app/patron-postgres-release.json\n' >> "$base/backend/Dockerfile.build"
  postgres_sha=$(sha256sum "$out/postgres-release.json" | cut -d' ' -f1)
  docker build --platform linux/amd64 "${labels[@]}" --label io.patron.image.role=backend \
    --label "io.patron.postgres.sha256=$postgres_sha" -f "$base/backend/Dockerfile.build" -t "$backend" "$base/backend"
  docker run --rm --entrypoint node "$backend" -e 'const fs=require("node:fs");const m=require("./mcp-servers.json");if(!m.length||!fs.existsSync("dist/index.js")||m.some(x=>!fs.existsSync(x.args[0])))process.exit(1);require("node:sqlite");JSON.parse(fs.readFileSync("overlay-status.json","utf8"))'
  if node -e 'const r=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));process.exit(r.overlays.filter(x=>["ocr-source","local-ocr-runtime"].includes(x.id)&&x.status!=="skipped").length===2?0:1)' "$out/overlays.json"; then
    docker run --rm --mount "type=bind,src=$recipe_root/scripts/smoke-ocr.mjs,dst=/tmp/smoke-ocr.mjs,readonly" --entrypoint node "$backend" /tmp/smoke-ocr.mjs /app
  else
    echo "::warning::Local scanned-PDF OCR overlay is not verified on this upstream; inspect overlay-status.json."
  fi
fi
if [[ $build_frontend == true ]]; then
  docker build --platform linux/amd64 "${labels[@]}" --label io.patron.image.role=frontend -f "$base/frontend/Dockerfile.build" -t "$frontend" --build-arg "NEXT_PUBLIC_API_BASE_URL=$NEXT_PUBLIC_API_BASE_URL" --build-arg "NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL" --build-arg "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY=$NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY" "$base"
  docker run --rm --entrypoint node "$frontend" -e 'const f=require("node:fs");if(!f.existsSync("server.js")||!f.existsSync(".next/static"))process.exit(1)'
fi

