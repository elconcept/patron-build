#!/bin/sh
set -eu
: "${SUPERGATEWAY_API_KEY:?Configure SUPERGATEWAY_API_KEY at runtime}"
exec supergateway --config /app/config.json "$@"
