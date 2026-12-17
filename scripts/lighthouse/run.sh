#!/usr/bin/env bash
# The Lighthouse check of the site (`deno task lighthouse [path...]`): every page in
# lighthouserc.json, or only the paths given (`deno task lighthouse /tools/seed /about`), must
# score, in Lighthouse mobile, at least 95 for performance and 100 for accessibility, best
# practices and SEO, the median of three runs ("Design gate" in the global agent rules). Starts the
# built site (`deno task build` first) and nginx with gzip in front of it (nginx.conf), each on a
# free port, so two runs on one machine never answer each other, then runner.ts, which drives
# Lighthouse in one Chromium, skips a page's third run when the first two already settle every
# median, and measures a page below budget once more before failing it (verdict.ts). The Umami
# script is blocked during the runs: its `/umami` proxy exists only in production, and its 404
# would cost best practices. Each run's report lands in .lighthouseci/reports/.
# CI runs this script (.woodpecker/woodpecker.yml); run it the same way on a machine, from the
# repository root. Needs nginx, and a Chromium: `CHROME_PATH`, or the newest one Playwright
# installed. No server or Chrome outlives it, also when it is interrupted or sent TERM.
set -euo pipefail

ROOT=$PWD
HERE=$ROOT/scripts/lighthouse
[ -f _fresh/server.js ] || { echo "no build: run deno task build first"; exit 1; }

if [ -z "${CHROME_PATH:-}" ]; then
  CHROME_PATH=$(find "${PLAYWRIGHT_BROWSERS_PATH:-$HOME/.cache/ms-playwright}" \
    -path '*/chromium-*/chrome-linux*/chrome' -type f 2>/dev/null | sort -V | tail -n 1)
  [ -n "$CHROME_PATH" ] || { echo "no Chromium found: set CHROME_PATH"; exit 1; }
fi
export CHROME_PATH

SCRATCH=$(mktemp -d)
# Each server runs under `timeout`, which leads its own process group: cleanup signals the whole
# group, so the real server (and nginx's worker) stops, not only `timeout`. The runner shares this
# script's group, so it gets its own TERM, and stops its Chrome itself; the profile folder in the
# scratch folder names any Chrome left over, which gets a KILL.
SERVER_GROUPS=()
RUNNER=
cleanup() {
  set +e
  for group in "${SERVER_GROUPS[@]}"; do kill -TERM -- "-$group" 2>/dev/null; done
  [ -n "$RUNNER" ] && kill -TERM "$RUNNER" 2>/dev/null
  for _ in $(seq 1 25); do
    alive=
    for group in "${SERVER_GROUPS[@]}"; do kill -0 -- "-$group" 2>/dev/null && alive=1; done
    [ -n "$RUNNER" ] && kill -0 "$RUNNER" 2>/dev/null && alive=1
    [ -z "$alive" ] && break
    sleep 0.2
  done
  # `deno serve` does not exit on SIGTERM when it has open connections: stop it for good.
  for group in "${SERVER_GROUPS[@]}"; do kill -KILL -- "-$group" 2>/dev/null; done
  [ -n "$RUNNER" ] && kill -KILL "$RUNNER" 2>/dev/null
  pkill -KILL -f -- "--user-data-dir=$SCRATCH/chrome" 2>/dev/null
  SERVER_GROUPS=()
  RUNNER=
  find "$SCRATCH" -delete 2>/dev/null
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

wait_for() { # <name> <pid> <url>
  for _ in $(seq 1 120); do
    curl -fsS --max-time 2 -o /dev/null "$3" 2>/dev/null && return 0
    kill -0 "$2" 2>/dev/null || { echo "$1 stopped"; tail -n 40 "$SCRATCH/$1.log"; return 1; }
    sleep 0.5
  done
  echo "$1 did not answer at $3 within 60 s"
  tail -n 40 "$SCRATCH/$1.log"
  return 1
}

# Two free ports from the OS, both held until both are known, so they differ. Another process can
# take one before the servers bind it; then that server fails to start and wait_for says so.
read -r SITE_PORT NGINX_PORT < <(deno eval --no-config \
  'const [a, b] = [0, 0].map(() => Deno.listen({ hostname: "127.0.0.1", port: 0 }))
   console.log(a.addr.port, b.addr.port); a.close(); b.close()')
[ -n "${NGINX_PORT:-}" ] || { echo "no free ports"; exit 1; }
echo "site on 127.0.0.1:$SITE_PORT, nginx on 127.0.0.1:$NGINX_PORT"

# Each server's timeout is only a backstop for a cleanup that never ran: it matches the pipeline's
# 60-minute limit, as a loaded host stretches a run past 20 minutes (pipeline 2800's took 1222 s).
SERVER_LIMIT=3600
timeout "$SERVER_LIMIT" deno serve -A --port "$SITE_PORT" --host 127.0.0.1 _fresh/server.js \
  >"$SCRATCH/site.log" 2>&1 &
SERVER_GROUPS+=($!)
wait_for site "${SERVER_GROUPS[-1]}" "http://127.0.0.1:$SITE_PORT/"

sed -e "s/@NGINX_PORT@/$NGINX_PORT/" -e "s/@SITE_PORT@/$SITE_PORT/" "$HERE/nginx.conf" \
  >"$SCRATCH/nginx.conf"
timeout "$SERVER_LIMIT" nginx -p "$SCRATCH" -e stderr -c "$SCRATCH/nginx.conf" -g 'daemon off;' \
  >"$SCRATCH/nginx.log" 2>&1 &
SERVER_GROUPS+=($!)
wait_for nginx "${SERVER_GROUPS[-1]}" "http://127.0.0.1:$NGINX_PORT/"

# Run from the scratch folder, outside deno.json, deno.lock and node_modules: a tool for this check
# only, pinned in runner.ts, with the repository's minimum dependency age. The packages stay in
# the Deno cache: no node_modules folder. In the background, so a signal to this script runs the
# traps at once instead of after Lighthouse finishes.
cd "$SCRATCH"
deno run -A --no-config --no-lock --node-modules-dir=none --minimum-dependency-age=1440 \
  "$HERE/runner.ts" "$HERE/lighthouserc.json" "$ROOT/.lighthouseci/reports" \
  "http://127.0.0.1:$NGINX_PORT" "$SCRATCH/chrome" "$@" &
RUNNER=$!
status=0
wait "$RUNNER" || status=$?
RUNNER=
cd "$ROOT"
exit "$status"
