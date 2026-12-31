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
# A busy host lowers performance scores. When every page that failed twice missed only performance,
# mostly on a busy CPU (verdict.ts), this script builds the merge base of HEAD and the target branch
# (CI_COMMIT_TARGET_BRANCH, else main; on that branch itself, as in the cron runs, the commit
# production runs instead: live-base.ts) under HEAD's build id and asks both servers for every path
# those pages loaded (compare.ts), then times both on each path with the same status. All the same
# and no response more than 100 ms slower at the median: nothing measured here points at this
# change, and the check passes. A page whose bytes differ is measured with Lighthouse on both builds
# in turn (turns.ts): it passes when its median performance is at most 3 points below the base's.
# A slower path, a failed request, a lower median, a run with no score, no base (on the target
# branch: production's commit cannot be read or is not behind HEAD) or any step that fails: it stays
# red. So does a change under scripts/lighthouse/ or .github/workflows/, or to
# .woodpecker/woodpecker.yml, which can lower a score with the same bytes. Not seen: a slowdown of 3
# points or less per change, or per deploy on the target branch, on a page whose bytes differ, a
# slowdown under 100 ms per response, or one that shows only under parallel requests on a page with
# the same bytes; `lighthouse:live`, which never relaxes, checks the budget on the live site after
# each deploy.
# CI runs this script (.github/workflows/browser.yml on a pull request,
# .woodpecker/woodpecker.yml nightly); run it the same way on a machine, from the repository root.
# Needs nginx, and a Chromium: `CHROME_PATH`, or the newest one Playwright installed. No server or
# Chrome outlives it, also when it is interrupted or sent TERM.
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
# Lighthouse's runs (runner.ts, turns.ts): packages from the committed deno.lock beside them,
# frozen, outside deno.json; each command adds the folders it may write. --allow-run stays
# unrestricted: limited to Chrome's path, chrome.kill() fails and leaves Chrome running.
LIGHTHOUSE_FLAGS=(--no-prompt --allow-env --allow-sys --allow-net --allow-read --allow-run
  --no-config "--lock=$HERE/deno.lock" --frozen --node-modules-dir=none
  --minimum-dependency-age=1440)
# Each server runs under `timeout`, which leads its own process group: cleanup signals the whole
# group, so the real server (and nginx's worker) stops, not only `timeout`. The runner shares this
# script's group, so it gets its own TERM, and stops its Chrome itself; the profile folder in the
# scratch folder names any Chrome left over, which gets a KILL.
SERVER_GROUPS=()
RUNNER=
# The base's worktree, when the comparison below makes one.
BASE_DIR=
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
  # Only this run's own worktree, by path, locked or not (twice -f): no prune.
  if [ -n "$BASE_DIR" ]; then
    git -C "$ROOT" worktree remove -f -f "$BASE_DIR" 2>/dev/null
    [ -d "$BASE_DIR" ] && find "$BASE_DIR" -delete 2>/dev/null
  fi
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

# Runs a command of the base comparison under its own deadline and process group, so a signal to
# this script runs the traps at once and cleanup stops it; its output goes to $SCRATCH/<name>.log.
# Returns the command's exit code. 3 is a verdict of compare.ts or turns.ts, whose caller prints
# the whole log; any other failure prints the log's end here.
step() { # <name> <seconds> <command...>
  timeout -k 10 "$2" "${@:3}" >"$SCRATCH/$1.log" 2>&1 &
  SERVER_GROUPS+=($!)
  local code=0
  wait "$!" || code=$?
  [ "$code" = 0 ] || [ "$code" = 3 ] || tail -n 40 "$SCRATCH/$1.log"
  return "$code"
}

red() { # <why>
  echo "lighthouse: the red verdict stands: $1"
  return 1
}

# Passes (0) only when, for every doubtful page, the base's build answers every path the
# page loaded no faster by more than 100 ms, and, where the bytes differ, Lighthouse run on both in
# turn puts this build's median at most 3 points below the base's. Every
# failure returns 1 itself: `set -e` is off under `||`.
same_as_base() {
  local head base target shallow port nginx_port code
  target=${CI_COMMIT_TARGET_BRANCH:-main}
  head=$(git rev-parse HEAD) || { red "no git HEAD"; return 1; }
  shallow=$(git rev-parse --is-shallow-repository) || { red "no git repository"; return 1; }
  # A shallow clone: get the history, with no trees. A full clone, as CI's on a pull request, is
  # left as it is: --filter would turn it into a partial one.
  local fetch=(git fetch --no-tags origin "+refs/heads/$target:refs/remotes/origin/$target")
  [ "$shallow" = true ] && fetch+=("$head" --unshallow --filter=tree:0)
  step fetch 300 "${fetch[@]}" || { red "git fetch of $target failed"; return 1; }
  base=$(git merge-base HEAD "origin/$target") || { red "no merge base with $target"; return 1; }
  if [ "$base" = "$head" ]; then
    step live-base 120 deno run --quiet --frozen --no-prompt --allow-net=antonshubin.com \
      --allow-run=git "$HERE/live-base.ts" ||
      { red "HEAD is on $target, and no live base: $(tail -n 1 "$SCRATCH/live-base.log")"; return 1; }
    base=$(tail -n 1 "$SCRATCH/live-base.log")
  fi
  # A change to the check itself (no gzip, another image) can slow the pages with the same bytes.
  # Any git error counts as a change.
  local measure=(scripts/lighthouse .github/workflows .woodpecker/woodpecker.yml)
  { step committed 300 git diff --quiet "$base" HEAD -- "${measure[@]}" &&
    step uncommitted 300 git diff --quiet HEAD -- "${measure[@]}"; } || {
    red "the check itself changed (${measure[*]}): run it again when the host is quieter"
    return 1
  }
  echo "lighthouse: only performance, mostly on a busy CPU: comparing with the base $base"
  # Inside this checkout (ignored by git), not in $SCRATCH: the build's chunks depend on where
  # the sources are, and a build under /tmp named its files unlike one under /home.
  BASE_DIR=$(mktemp -d "$ROOT/.lighthouseci/base.XXXXXX") || { red "no folder for $base"; return 1; }
  step worktree 300 git worktree add --detach "$BASE_DIR" "$base" ||
    { red "no worktree of $base"; return 1; }
  cd "$BASE_DIR" || { red "no worktree of $base"; return 1; }
  step install 600 deno install --frozen || { red "install of $base failed"; return 1; }
  # The build id is in the pages: HEAD's, as this build has, or every page would differ.
  step build 600 env "DENO_DEPLOYMENT_ID=$head" deno task build ||
    { red "build of $base failed"; return 1; }
  port=$(free_ports 1) || { red "no free port"; return 1; }
  timeout "$SERVER_LIMIT" deno serve -A --port "$port" --host 127.0.0.1 _fresh/server.js \
    >"$SCRATCH/base-site.log" 2>&1 &
  SERVER_GROUPS+=($!)
  wait_for base-site "$!" "http://127.0.0.1:$port/" || { red "the base site did not start"; return 1; }
  cd "$SCRATCH" || return 1
  code=0
  step compare 600 deno run --no-config --no-lock --allow-net=127.0.0.1 --allow-read="$SCRATCH" \
    --allow-write="$SCRATCH" "$HERE/compare.ts" "$SCRATCH/doubtful.json" \
    "http://127.0.0.1:$SITE_PORT" "http://127.0.0.1:$port" "$base" "$SCRATCH/changed.json" ||
    code=$?
  case $code in
    0) cat "$SCRATCH/compare.log"; return 0 ;;
    3) cat "$SCRATCH/compare.log" ;;
    *) red "a path is slower than on $base, or the comparison failed (exit $code)"; return 1 ;;
  esac
  # Gzip in front of the base too, as in front of this build, or the scores would not compare. Its
  # own prefix folder: nginx.conf's pid file is relative to it.
  nginx_port=$(free_ports 1) || { red "no free port"; return 1; }
  start_nginx base-nginx "$SCRATCH/base-nginx" "$nginx_port" "$port" ||
    { red "the base's nginx did not start"; return 1; }
  code=0
  step turns 1200 deno run "${LIGHTHOUSE_FLAGS[@]}" --allow-write="$SCRATCH" \
    "$HERE/turns.ts" "$SCRATCH/changed.json" \
    "http://127.0.0.1:$NGINX_PORT" "http://127.0.0.1:$nginx_port" "$SCRATCH/chrome" \
    "$HERE/lighthouserc.json" || code=$?
  case $code in
    0) cat "$SCRATCH/turns.log" ;;
    3) cat "$SCRATCH/turns.log"
      red "measured in turn with $base: a page is slower, or a run has no score"; return 1 ;;
    124 | 137) red "measuring in turn with $base passed its deadline"; return 1 ;;
    *) red "measuring in turn with $base failed (exit $code)"; return 1 ;;
  esac
}

# Starts nginx with gzip (nginx.conf) in front of a site, under the server's backstop timeout.
start_nginx() { # <name> <prefix folder> <port> <site port>
  mkdir -p "$2" || return 1
  sed -e "s/@NGINX_PORT@/$3/" -e "s/@SITE_PORT@/$4/" "$HERE/nginx.conf" >"$2/nginx.conf" ||
    return 1
  timeout "$SERVER_LIMIT" nginx -p "$2" -e stderr -c "$2/nginx.conf" -g 'daemon off;' \
    >"$SCRATCH/$1.log" 2>&1 &
  SERVER_GROUPS+=($!)
  wait_for "$1" "$!" "http://127.0.0.1:$3/"
}

# Two free ports from the OS, both held until both are known, so they differ. Another process can
# take one before the servers bind it; then that server fails to start and wait_for says so.
free_ports() { # <count>
  deno eval --no-config \
    'const all = [...Array(Number(Deno.args[0]))].map(() => Deno.listen({ hostname: "127.0.0.1", port: 0 }))
     console.log(all.map((l) => l.addr.port).join(" ")); all.forEach((l) => l.close())' "$1"
}
read -r SITE_PORT NGINX_PORT < <(free_ports 2)
[ -n "${NGINX_PORT:-}" ] || { echo "no free ports"; exit 1; }
echo "site on 127.0.0.1:$SITE_PORT, nginx on 127.0.0.1:$NGINX_PORT"

# Each server's timeout is only a backstop for a cleanup that never ran: it matches the CI job's
# 60-minute limit, as a loaded host stretches a run past 20 minutes (pipeline 2800's took 1222 s).
SERVER_LIMIT=3600
timeout "$SERVER_LIMIT" deno serve -A --port "$SITE_PORT" --host 127.0.0.1 _fresh/server.js \
  >"$SCRATCH/site.log" 2>&1 &
SERVER_GROUPS+=($!)
wait_for site "${SERVER_GROUPS[-1]}" "http://127.0.0.1:$SITE_PORT/"

start_nginx nginx "$SCRATCH" "$NGINX_PORT" "$SITE_PORT"

# Run from the scratch folder, outside deno.json, its lock and node_modules: a tool for this check
# only, pinned in chrome.ts and locked in deno.lock here, with the repository's minimum dependency
# age. The packages stay in the Deno cache: no node_modules folder. In the background, so a signal
# to this script runs the traps at once instead of after Lighthouse finishes.
cd "$SCRATCH"
LIGHTHOUSE_DOUBTFUL_FILE="$SCRATCH/doubtful.json" \
  deno run "${LIGHTHOUSE_FLAGS[@]}" --allow-write="$ROOT/.lighthouseci/reports,$SCRATCH" \
  "$HERE/runner.ts" "$HERE/lighthouserc.json" "$ROOT/.lighthouseci/reports" \
  "http://127.0.0.1:$NGINX_PORT" "$SCRATCH/chrome" "$@" &
RUNNER=$!
status=0
wait "$RUNNER" || status=$?
RUNNER=
cd "$ROOT"
if [ "$status" = 3 ]; then
  status=0
  same_as_base || status=1
fi
exit "$status"
