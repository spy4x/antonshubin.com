#!/usr/bin/env bash
# Real deploy entry point, local Git history, no network or server.
set -euo pipefail

case ${0##*/} in
  git)
    if [[ -v GIT_WRAPPER_DEPTH ]]; then exit 1; fi
    export GIT_WRAPPER_DEPTH=1
    if [[ $1 == fetch ]]; then touch "$HOME/fetched"; fi
    if [[ $1 == rev-parse && $2 == --disambiguate=abcd ]]; then
      exec "$REAL_GIT" rev-list HEAD
    fi
    exec "$REAL_GIT" "$@" ;;
  ssh)
    if [[ ${!#} == 'docker exec antonshubincom-web printenv BUILD_ID' ]]; then
      echo read >> "$HOME/events"
      cat "$HOME/live"
      exit "${READ_EXIT:-0}"
    fi
    echo "write $(git rev-parse HEAD)" >> "$HOME/events"
    if [[ ${!#} == *'previous='* ]]; then
      echo "previous=$(cat "$HOME/live")"
      exit
    fi
    exit 1 ;; # Fail the build and the rollback locally.
  rsync)
    # Replace only the destination. Exercise the real filters and --delete.
    if [[ ! -d $HOME/source ]]; then
      [[ -f .env.deploy && -f .env.prod ]]
      mkdir -p "$HOME/source/data"
      echo saved > "$HOME/source/data/subscribers.json"
      touch "$HOME/source/obsolete"
      /usr/bin/rsync "${@:1:$#-1}" "$HOME/source/"
      [[ -f $HOME/source/scripts/deploy.ts && ! -e $HOME/source/obsolete ]]
      [[ $(cat "$HOME/source/data/subscribers.json") == saved ]]
      ! compgen -G "$HOME/source/.env*" || exit 1
      echo source >> "$HOME/events"
    else
      mkdir "$HOME/settings"
      /usr/bin/rsync "${@:1:$#-1}" "$HOME/settings/"
      [[ $(ls -A "$HOME/settings") == .env.prod ]]
      cmp .env.prod "$HOME/settings/.env.prod"
      echo settings >> "$HOME/events"
    fi
    exit ;;
  hourly-main.sh)
    echo "$*" >> "$HOME/events"
    if [[ -e $HOME/second ]]; then
      if [[ $1 == --latest && -e $HOME/newer ]]; then
        cat "$HOME/newer"
      else
        cat "$HOME/second"
      fi
      exit "${SECOND_PROOF_EXIT:-${PROOF_EXIT:-0}}"
    else
      cat "$HOME/proof"
      cp "$HOME/again" "$HOME/second"
    fi
    exit "${PROOF_EXIT:-0}" ;;
esac

root=$PWD
export DENO_DIR="${DENO_DIR:-$HOME/.cache/deno}"
tmp=$(mktemp -d)
trap 'find "${tmp:?}" -delete' EXIT
REAL_GIT=$(realpath -e "$(type -P git)")
export REAL_GIT HOME="$tmp" PATH="$tmp:$PATH"
install -m700 "$0" "$tmp/ssh"
install -m700 "$0" "$tmp/rsync"
install -m700 "$0" "$tmp/git"
git init -q -b main "$tmp/site"
cd "$tmp/site"
git config user.email test@example.org
git config user.name Test
git remote add origin .
mkdir scripts
touch .dockerignore
echo '.env*' > .gitignore
echo 'throw Error("historical deploy ran")' > scripts/deploy.ts
echo 'throw Error("historical lock ran")' > scripts/deploy-lock.ts
git add .
git commit -qm live
old=$(git rev-parse HEAD)
git switch -qc side
git commit -q --allow-empty -m side
side=$(git rev-parse HEAD)
git switch -q main
git merge -q --no-ff side -m candidate
sha=$(git rev-parse HEAD)
cp "$root"/scripts/{deploy,deploy-lock,deploy-source-check,deploy-rollback,ssh-options}.ts scripts/
install -m700 "$root/scripts/deploy-gate.test.sh" scripts/hourly-main.sh
echo 'export function checkDeployEnv() {}' > scripts/deploy-env-check.ts
echo 'export function checkPosts() { Deno.writeTextFileSync(Deno.env.get("HOME") + "/posts", "") }' > scripts/posts-check.ts
echo 'export function checkLiveBuildId() {}' > scripts/build-id-check.ts
echo 'export function failingSitemapPages() {}' > scripts/sitemap-check.ts
echo 'export function withSitemapDates(file, write, upload) { return upload() }' > scripts/sitemap-dates-file.ts
echo 'export function envValue() {}; export function liveBuildId() {}; export function purgeAfterDeploy() {}; export function waitForBuild() {}' > scripts/cloudflare-purge.ts
echo 'export function decryptEnvFiles() { for (const name of [".env.prod", ".env.deploy"]) Deno.writeTextFileSync(name, name) }' > scripts/env.ts
jq '{lock:false,tasks:{deploy:.tasks.deploy},imports:{"@std/path":.imports["@std/path"],"@spy4x/server/env-age64":"./scripts/env.ts"}}' "$root/deno.json" > deno.json
git add .
git commit -qm runner
tip=$(git rev-parse HEAD)

if GIT_WRAPPER_DEPTH= git fetch || [[ -e $tmp/fetched ]]; then
  echo "FAIL nested git fetch reached the fixture"
  exit 1
fi
echo "pass nested git stops before fetch"
matches=$(git rev-parse --disambiguate=abcd)
if [[ $matches != *"$old"* || $matches != *"$sha"* ]]; then
  echo "FAIL ambiguous build must match both live and candidate commits"
  exit 1
fi
echo "pass ambiguous build matches multiple commits"

# A denied release never starts the snapshot.
expect() {
  local name=$1 expected=$2 code=0
  shift 2
  : > "$tmp/events"
  find "$tmp/second" -delete 2>/dev/null || true
  deno task deploy "$@" > "$tmp/log" 2>&1 || code=$?
  if [[ $(cat "$tmp/events") != "$expected" || $code != "${STATUS:-1}" ]]; then
    echo "FAIL $name (exit $code)"
    cat "$tmp/log" "$tmp/events"
    exit 1
  fi
  [[ $(git worktree list | wc -l) == 1 ]]
  echo "pass $name"
}
echo "$sha" > "$tmp/proof"
echo "$sha" > "$tmp/again"
echo "${old:0:8}" > "$tmp/live"
daily=$'--latest\n--verify '"$sha"
read_live="$daily"$'\nread'
release="write $sha"$'\nsource\nsettings\n'"write $sha"$'\n'"write $sha"
expect "daily ships a historical payload with current safeguards" "$read_live"$'\n'"$release"
find "$tmp/source" "$tmp/settings" -delete
echo "$tip" > "$tmp/newer"
expect "daily ships chosen commit even when a newer pass lands" "$read_live"$'\n'"$release"
find "$tmp/source" "$tmp/settings" "$tmp/newer" -delete
expect "exact hotfix" "--verify $sha"$'\n'"--verify $sha"$'\nread\n'"$release" --hotfix "$sha"
expect "wrong hotfix" "--verify $tip" --hotfix "$tip"
expect "short hotfix" "" --hotfix "${sha:0:8}"
expect "older flag" "" --older-commit
cp -r scripts other
if deno run -A other/deploy.ts > "$tmp/direct" 2>&1; then exit 1; fi
grep -q "own checkout" "$tmp/direct" || { cat "$tmp/direct"; exit 1; }
find other -delete
echo "pass mismatched direct script"
PROOF_EXIT=1 expect "failed proof despite SHA" --latest
SECOND_PROOF_EXIT=1 expect "second proof failed" "$daily"
echo "" > "$tmp/again"
expect "second proof missing" "$daily"
echo "$tip" > "$tmp/again"
expect "changed proof" "$daily"
echo "$sha" > "$tmp/again"
for proof in "" bad "$sha"$'\n'"$sha" "$sha"$'\n'; do
  echo "$proof" > "$tmp/proof"
  expect "missing, malformed or multiple results" --latest
done
head -c 1000000 /dev/zero > "$tmp/proof"
expect "oversized proof" --latest
echo "$sha" > "$tmp/proof"
READ_EXIT=1 expect "live read failed" "$read_live"
for live in "" bad abcd "$old"$'\n'"$old" 00000000 "$(git rev-parse HEAD:deno.json)" "$side"; do
  echo "$live" > "$tmp/live"
  expect "absent, malformed, ambiguous, multiple, unknown or off-chain live" "$read_live"
done
for live in "$sha" "$tip"; do
  echo "$live" > "$tmp/live"
  STATUS=0 expect "same or newer live skips" "$read_live"
done
# Hold the same lock as a hotfix. A daily invocation must not select or
# inspect production until the hotfix has finished advancing it.
echo "$old" > "$tmp/live"
: > "$tmp/events"
exec 8> "$HOME/.local/state/seed-deploy/cloudlab%3Aapps%2Fantonshubin.com.lock"
flock 8
find "$tmp/fetched" -delete
timeout 30 deno run -A scripts/deploy.ts 8>&- > "$tmp/wait" 2>&1 &
pid=$!
timeout 15 bash -c 'until grep -q "Another deploy is running" "$HOME/wait"; do sleep .1; done'
early=false
[[ ! -s $tmp/events && ! -e $tmp/fetched ]] || early=true
echo "$tip" > "$tmp/live"
exec 8>&-
wait "$pid"
if $early; then echo "FAIL work before lock"; exit 1; fi
[[ -e $tmp/fetched && $(cat "$tmp/events") == "$read_live" ]]
echo "pass daily rereads live after hotfix"
touch dirty
find "$tmp/posts" -delete
expect "dirty runner" ""
[[ ! -e $tmp/posts ]]
git clean -qf -- dirty
git switch -q --detach "$sha"
git restore --source="$tip" --staged --worktree .
git commit -qm unmerged
expect "unmerged runner" ""
git branch -f main "$tip"
git switch -q --detach "$tip"
git commit --allow-empty -qm ahead
git branch -f main HEAD
git switch -q --detach "$tip"
expect "stale runner" ""
