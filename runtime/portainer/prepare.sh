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
if [ ! -s /state/install.env ]; then
  if [ -e /pgdata/PG_VERSION ]; then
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
    fs.writeFileSync("/state/.env.new", `PATRON_PUBLIC_URL=${process.env.PATRON_PUBLIC_URL}\nPATRON_ADMIN_EMAIL=${process.env.ADMIN_EMAIL}\nPATRON_ADMIN_PASSWORD=${process.env.ADMIN_PASSWORD}\n`, { mode: 0o600 });
  '
  chmod 0600 /state/.env.new
  mv /state/.env.new /state/.env
  cp docker-compose.yml /state/docker-compose.yml
  cp .env /state/install.new
  mv /state/install.new /state/install.env
else
  cp /state/install.env .env
  # The upstream helper also enables the JWK settings in its own Compose file.
  # Keep the generated pair, including the original keys, across recreations.
  cp /state/docker-compose.yml docker-compose.yml
fi
export SUPABASE_PUBLIC_URL="$PATRON_PUBLIC_URL"
export SITE_URL="$PATRON_PUBLIC_URL" API_EXTERNAL_URL="$PATRON_PUBLIC_URL/auth/v1"
export SUPABASE_PUBLISHABLE_KEY="$(cat /opt/stack/public-key)"
export DISABLE_SIGNUP=true ENABLE_ANONYMOUS_USERS=false STUDIO_DEFAULT_PROJECT=Patron
# Only render the official config. No host files, Docker socket or nested daemon.
docker-compose --project-name supabase -f docker-compose.yml --env-file .env config --format json > /tmp/settings.json
node /opt/stack/volumes.mjs
echo 'Supabase, Patron and MinIO configuration ready.'
