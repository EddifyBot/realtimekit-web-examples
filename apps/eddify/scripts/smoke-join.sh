#!/usr/bin/env bash
# Live check against the running product dev server: each /join mints a fresh, distinct
# participant token per role. Tokens are never printed (only a short fingerprint).
set -euo pipefail
ORIGIN="${1:-http://localhost:5174}"
declare -A seen=()

for path in /join /join /join?role=host /join?role=host; do
  headers=$(curl -s -o /dev/null -D - --max-time 30 "$ORIGIN$path")
  status=$(awk 'NR==1{print $2}' <<<"$headers")
  location=$(awk 'tolower($1)=="location:"{print $2}' <<<"$headers" | tr -d '\r')
  token=${location#/?authToken=}
  if [[ "$status" != 302 || "$location" != "/?authToken="* || -z "$token" ]]; then
    echo "FAIL $path -> status=$status location-prefix=${location:0:13}" >&2
    exit 1
  fi
  if [[ -n "${seen[$token]:-}" ]]; then
    echo "FAIL $path reused a token" >&2
    exit 1
  fi
  seen[$token]=1
  echo "OK   $path -> 302 /?authToken=<len ${#token}, sha256 $(printf %s "$token" | sha256sum | cut -c1-12)>"
done
echo "smoke-join: ${#seen[@]} requests, ${#seen[@]} distinct tokens"
