#!/bin/sh
# Runs only in the setup container. Never print the output of the key generators.
set -eu
umask 077
cd /tmp
cp /opt/stack/supabase/docker-compose.yml .
cp /opt/stack/supabase/.env.example .env

PATRON_PUBLIC_URL="$(node -e '
  const raw = process.env.PATRON_PUBLIC_URL || "";
  let u; try { u = new URL(raw); } catch {}
  if (!u || !["https:", "http:"].includes(u.protocol) || u.origin !== raw || raw === "https://patron-origin.invalid") {
    console.error("PATRON_PUBLIC_URL must be an HTTP(S) origin without a path or trailing slash");
    process.exit(1);
  }
  process.stdout.write(u.origin);
')"
export PATRON_PUBLIC_URL

# Create unified bind-mount directory layout under /data (host PATRON_DATA_DIR).
mkdir -p \
  /data/install \
  /data/patron \
  /data/minio \
  /data/supabase/db-data \
  /data/supabase/db-config \
  /data/supabase/storage \
  /data/supabase/snippets \
  /data/supabase/functions \
  /data/supabase/deno-cache \
  /data/runtime/db \
  /data/runtime/auth \
  /data/runtime/rest \
  /data/runtime/realtime \
  /data/runtime/storage \
  /data/runtime/meta \
  /data/runtime/studio \
  /data/runtime/functions \
  /data/runtime/supavisor \
  /data/runtime/api-gw \
  /data/runtime/minio \
  /data/runtime/backend \
  /data/runtime/frontend \
  /data/runtime/account \
  /data/runtime/web

# Enforce directory permissions for non-root containers while keeping /data/install private.
chmod 0700 /data/install
chown 1100:1100 /data/patron
chmod 0750 /data/patron
chown 1000:1000 /data/minio
chmod 0700 /data/minio
chmod 0755 /data/supabase /data/supabase/db-config /data/supabase/functions
chmod 0777 /data/supabase/storage /data/supabase/snippets /data/supabase/deno-cache
chmod 0755 /data/runtime \
  /data/runtime/db /data/runtime/auth /data/runtime/rest /data/runtime/realtime \
  /data/runtime/storage /data/runtime/meta /data/runtime/studio /data/runtime/functions \
  /data/runtime/supavisor /data/runtime/api-gw /data/runtime/minio /data/runtime/backend \
  /data/runtime/frontend /data/runtime/account /data/runtime/web

# Auto-create user-editable models.toml from upstream defaults on first start ONLY.
# Never overwrite an existing models.toml across restarts or rebuilds.
if [ ! -e /data/models.toml ]; then
  cp /opt/stack/models.default.toml /data/models.toml
  chown "$(stat -c '%u:%g' /data)" /data/models.toml 2>/dev/null || true
  chmod 0644 /data/models.toml
fi
if [ -d /data/models.toml ]; then
  echo '/data/models.toml must be a regular file, not a directory.' >&2
  exit 1
fi
chmod a+r /data/models.toml
ln -f /data/models.toml /data/runtime/backend/models.toml 2>/dev/null \
  || cp /data/models.toml /data/runtime/backend/models.toml
chmod a+r /data/runtime/backend/models.toml

if [ ! -s /data/install/install.env ]; then
  if [ -e /data/supabase/db-data/PG_VERSION ]; then
    echo 'Restore the original installation keys for this database.' >&2
    exit 1
  fi
  sh /opt/stack/supabase/utils/generate-keys.sh --update-env >/dev/null
  sh /opt/stack/supabase/utils/add-new-auth-keys.sh --update-env >/dev/null
  ADMIN_EMAIL="${PATRON_ADMIN_EMAIL:-admin@patron.local}"
  ADMIN_PASSWORD="${PATRON_ADMIN_PASSWORD:-}"
  if [ -z "$ADMIN_PASSWORD" ]; then
    ADMIN_PASSWORD="$(openssl rand -hex 24)"
  fi
  {
    printf '\nDOWNLOAD_SIGNING_SECRET=%s\n' "$(openssl rand -hex 32)"
    printf 'USER_API_KEYS_ENCRYPTION_SECRET=%s\n' "$(openssl rand -hex 32)"
    printf 'MINIO_ROOT_USER=patron%s\n' "$(openssl rand -hex 6)"
    printf 'POOLER_TENANT_ID=patron-%s\n' "$(openssl rand -hex 6)"
  } >> .env
  ADMIN_EMAIL="$ADMIN_EMAIL" ADMIN_PASSWORD="$ADMIN_PASSWORD" node -e '
    const fs = require("node:fs");
    const q = v => v.includes("\n") || v.includes("\r") ? (() => { throw Error("Invalid newline in credential"); })()
      : "'"'"'" + v.replaceAll("'"'"'", "'"'"'\\'"'"''"'"'") + "'"'"'";
    fs.appendFileSync(".env", `PATRON_ADMIN_EMAIL=${q(process.env.ADMIN_EMAIL)}\nPATRON_ADMIN_PASSWORD=${q(process.env.ADMIN_PASSWORD)}\n`);
    fs.writeFileSync("/data/install/.env.new", `PATRON_PUBLIC_URL=${process.env.PATRON_PUBLIC_URL}\nPATRON_ADMIN_EMAIL=${process.env.ADMIN_EMAIL}\nPATRON_ADMIN_PASSWORD=${process.env.ADMIN_PASSWORD}\n`, { mode: 0o600 });
  '
  chmod 0600 /data/install/.env.new
  mv /data/install/.env.new /data/install/.env
  cp docker-compose.yml /data/install/docker-compose.yml
  cp .env /data/install/install.new
  mv /data/install/install.new /data/install/install.env
else
  cp /data/install/install.env .env
  # The upstream helper also enables the JWK settings in its own Compose file.
  # Keep the generated pair, including the original keys, across recreations.
  cp /data/install/docker-compose.yml docker-compose.yml
fi

export SUPABASE_PUBLIC_URL="$PATRON_PUBLIC_URL"
export SITE_URL="$PATRON_PUBLIC_URL" API_EXTERNAL_URL="$PATRON_PUBLIC_URL/auth/v1"
export DISABLE_SIGNUP="${PATRON_DISABLE_SIGNUP:-false}"
export ENABLE_EMAIL_AUTOCONFIRM="${PATRON_EMAIL_AUTOCONFIRM:-true}"
export ENABLE_ANONYMOUS_USERS=false STUDIO_DEFAULT_PROJECT=Patron
# Only render the official config. No host files, Docker socket or nested daemon.
docker-compose --project-name supabase -f docker-compose.yml --env-file .env config --format json > /tmp/settings.json
node /opt/stack/volumes.mjs
echo 'Supabase, Patron, MinIO and models.toml configuration ready.'
