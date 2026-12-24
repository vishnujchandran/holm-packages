#!/usr/bin/env bash
# A disposable Holm node for tests, with its own home, database and port: node.sh up|down
# `people <app>` signs in three made-up people and writes them to .node/people-<app>.json.
# It starts only when HOLM_ACCEPT_TEST_LICENSE=1 is set. Read the license with `holm license show`.
set -euo pipefail
cd "$(dirname "$0")/.."
N="$PWD/.node"; PORT="${PORT:-8493}"; HOLM="${HOLM:-$(command -v holm)}"
LICENSE=holm-usage-license-v1@sha256:898163f1d2592ae95c7b722b8b89c9de371bbfe22f96259b030049cd6b250d3e
h() { env HOME="$N/home" HOLM_DB_PATH="$N/data.db" HOLM_GEO_AUTOSYNC=0 "$HOLM" "$@"; }
case "${1:-}" in
  up)
    [ "${HOLM_ACCEPT_TEST_LICENSE:-}" = 1 ] || { echo "Refusing to accept Holm's usage license for you. Read it with: holm license show" >&2; echo "Then rerun with HOLM_ACCEPT_TEST_LICENSE=1 for this disposable local test node." >&2; exit 1; }
    [ ! -e "$N" ] || { echo ".node exists: run node.sh down first" >&2; exit 1; }
    mkdir -p "$N/home"; chmod 700 "$N"
    h server init --db "$N/data.db" --username admin --password "$(head -c 18 /dev/urandom | base64)" --domain holm.localhost \
      --env development --port "$PORT" --accept-license "$LICENSE" >"$N/init.log"
    nohup env HOLM_ENABLE_DEV_LOGIN=1 HOME="$N/home" HOLM_DB_PATH="$N/data.db" HOLM_GEO_AUTOSYNC=0 "$HOLM" server start --db "$N/data.db" --bind 127.0.0.1 --port "$PORT" >"$N/server.log" 2>&1 &
    echo $! >"$N/pid"
    # A node answers 503 while it is still starting.
    for _ in $(seq 160); do
      code=$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$PORT/" || true)
      case "$code" in 000|503) sleep 0.25;; *) echo "node up on $PORT"; exit 0;; esac
    done
    echo "the node did not start:" >&2; tail -5 "$N/server.log" >&2; exit 1;;
  deploy) h app deploy "dist/$2" --spec-v1 --host "$2.holm.localhost" --force;;
  people)
    echo '[' >"$N/people-$2.json"; sep=
    for who in Asha Ben Chioma; do
      h test create-user --email "$who@test.local" --name "$who" --role user >/dev/null
      printf '%s{"name":"%s","session":"%s"}' "$sep" "$who" "$(h test create-session --address "$who@test.local" --host "$2.holm.localhost" | tr -d '\n')" >>"$N/people-$2.json"; sep=,
    done; echo ']' >>"$N/people-$2.json";;
  cli) shift; h "$@";;
  down) [ -f "$N/pid" ] && kill "$(cat "$N/pid")" 2>/dev/null || true; sleep 1; rm -rf "$N"; echo "node down";;
  *) echo "usage: node.sh up|deploy <app>|people <app>|cli ...|down" >&2; exit 2;;
esac
