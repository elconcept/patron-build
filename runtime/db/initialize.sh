#!/bin/sh
# Runs after the Supabase initialization scripts, only during initdb.
set -eu
test ! -e "$PGDATA/.patron-schema"
test "$(psql -XAt -U postgres -d postgres --set ON_ERROR_STOP=1 -c \
  "select count(*) from pg_tables where schemaname = 'public'")" = 0
psql -X -U postgres -d postgres --single-transaction --set ON_ERROR_STOP=1 --file=/opt/patron/schema.sql
sha256sum /opt/patron/schema.sql > "$PGDATA/.patron-schema"
