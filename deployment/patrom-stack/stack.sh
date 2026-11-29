#!/bin/sh
set -eu
action=${1:-up}
case "$action" in up|recreate|restart) ;; *) echo 'Use stack.sh up|recreate|restart' >&2; exit 2 ;; esac
root=$(CDPATH='' cd -P "$(dirname "$0")" && pwd)
test "$(basename "$root")" = patrom-stack
test -f "$root/deployment-daemon.json"
test -f "$root/operator-launcher.mjs"
# No host Node, jq, registry credential extraction, or remote Docker context.
broker=$(cat "$root/operator-launcher.mjs")
exec env -i PATH="$PATH" HOME="${HOME:-/root}" docker --host unix:///var/run/docker.sock exec -i wud node --input-type=module -e "$broker" -- "$action" "$root" < "$root/deployment-daemon.json"
