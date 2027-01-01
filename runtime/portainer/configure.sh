#!/bin/sh
# Use a private, short-lived Patron process for the normal operator API.
# Restart only this process when Patron requests it. No Docker socket.
set -eu
# The supplied password is only for a new operator. Supabase owns it afterwards.
if [ -f "$HOME/.patron/first-start" ]; then
  echo 'Patron operator already provisioned.'
  exit 0
fi
. /run/patron/env
. /run/account/env
if [ -z "${PATRON_ADMIN_PASSWORD:-}" ]; then
  echo 'Missing PATRON_ADMIN_PASSWORD for initial operator setup.' >&2
  exit 1
fi
export PATRON_HOST=127.0.0.1
start() {
  node dist/index.js >/tmp/patron.log 2>&1 &
  pid=$!
  for n in $(seq 1 90); do
    if curl -fsS http://127.0.0.1:3001/health >/dev/null 2>&1; then return; fi
    kill -0 "$pid" || break
    sleep 1
  done
  echo 'Patron did not start during account setup.' >&2
  exit 1
}
stop() {
  kill "$pid" 2>/dev/null || true
  wait "$pid" || true
}
trap 'stop' EXIT
start
node /run/account/account.mjs account
for stage in enable approve; do
  result=0
  node /run/account/account.mjs "$stage" || result=$?
  case "$result" in
    0) ;;
    10) stop; start ;;
    *) exit "$result" ;;
  esac
done
mkdir -p "$HOME/.patron"
touch "$HOME/.patron/first-start"
echo 'Patron operator ready.'
