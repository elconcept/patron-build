#!/usr/bin/env bash
set -euo pipefail
base=$1
# Work only on temporary checkouts. Upstream TS/JS remains unchanged.
for unit in backend frontend; do
  src="$base/$unit/Dockerfile"
  dst="$base/$unit/Dockerfile.build"
  awk -v unit="$unit" '
    /^FROM node:20-bookworm-slim AS / {sub("node:20-bookworm-slim","node:22-bookworm-slim")}
    /^RUN npm ci / {print "RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*"}
    unit=="frontend" && /^COPY package.json package-lock.json .\/$/ {print "COPY frontend/package.json frontend/package-lock.json ./"; next}
    unit=="frontend" && /^COPY \. \.$/ {print "COPY frontend/ ./"; print "COPY backend/src/lib/builtinWorkflows.ts /backend/src/lib/builtinWorkflows.ts"; next}
    /^USER patron$/ {print "COPY LICENSE NOTICE /usr/share/doc/patron/"}
    {print}
  ' "$src" > "$dst"
done
# Backend context is its subdirectory; frontend context is the upstream root.
cp "$base/LICENSE" "$base/NOTICE" "$base/backend/"
# Reuse upstream frontend ignore patterns for root context while excluding the large MCP bundle.
cat > "$base/frontend/Dockerfile.build.dockerignore" <<'EOF'
.git
**/.git
**/node_modules
**/.next
**/.env
**/.env.*
backend/mcp-bundled
EOF
