#!/usr/bin/env bash
set -euo pipefail

# Unexpected requests never reach a real API or repository.
case ${0##*/} in
  git)
    [[ $* == "rev-list --first-parent refs/remotes/origin/main" ]]
    cat "$HOME/history"
    [[ ! -e $HOME/git-error ]]
    exit ;;
  gh)
    echo gh >> "$HOME/requests"
    case "$1 $2" in
      "api repos/spy4x/antonshubin.com/git/ref/heads/main")
        jq -n --arg sha "$SHA" '{ref:"refs/heads/main",object:{type:"commit",$sha}}' ;;
      "issue list")
        [[ $* == *"--author spy4x"* && ! -e $HOME/list-error ]]
        cat "$HOME/issues" ;;
      "issue create")
        [[ $* == *"--label p1-critical"* ]]
        body=$(cat)
        [[ $body == '<!-- agent -->'$'\n<!-- issue-origin '* ]]
        jq --arg body "$body" --arg title "$4" '.+[{number:42,author:{login:"spy4x"},$title,$body}]' \
          "$HOME/others" > "$HOME/issues"
        echo create >> "$HOME/events" ;;
      "issue comment")
        [[ $3 == 42 && $(cat) == '<!-- agent -->'* ]]
        echo update >> "$HOME/events" ;;
      "issue close")
        [[ $3 == 42 ]]
        cp "$HOME/others" "$HOME/issues"
        echo close >> "$HOME/events" ;;
      *) exit 2 ;;
    esac
    exit ;;
  woodpecker-api.sh)
    echo "$*" >> "$HOME/requests"
    case "$*" in
      repos/3/cron) echo '[{"id":5,"repo_id":3,"branch":"main","enabled":false,"name":"hourly"}]' ;;
      "repos/3/cron/5 -X POST")
        echo post >> "$HOME/posts"
        [[ ! -e $HOME/uncertain ]]
        jq -n --arg commit "${DISPATCH_SHA:-$SHA}" --argjson number "$(wc -l < "$HOME/posts")" \
          '{id:$number,$number,$commit}' ;;
      repos/3/pipelines/*)
        [[ ! -e $HOME/offline ]]
        cat "$HOME/${1##*/}" ;;
      *) exit 2 ;;
    esac
    exit ;;
esac

HOME=$(mktemp -d)
export HOME PATH="$HOME:$PATH"
trap 'find "${HOME:?}" -delete' EXIT
install -m700 "$0" "$HOME/gh"
install -m700 "$0" "$HOME/git"
install -Dm700 "$0" "$HOME/sync/code/dotfiles/tools/woodpecker-api.sh"
dir=$HOME/.local/state/anton-hourly
state=$dir/runs.json
script=${0%/*}/hourly-main.sh
echo '[{"number":9,"title":"Hourly checks failed on main","author":{"login":"spy4x"},"body":"Manual"}]' > "$HOME/others"
cp "$HOME/others" "$HOME/issues"
touch "$HOME/events"
export SHA

# Build one successful pipeline, then change just the field under test.
pipeline() {
  printf -v SHA '%040x' "$1"
  jq -n --arg sha "$SHA" --argjson n "$1" '
    def workflow($name;$steps):
      {name:$name,state:"success",pipeline_id:$n,
       children:($steps|map({name:.,state:"success",exit_code:0,pipeline_id:$n,finished:(now|floor)}))};
    {number:$n,id:$n,commit:$sha,branch:"main",ref:"refs/heads/main",event:"cron",
     cron:"hourly",status:"success",created:(now|floor),finished:(now|floor),
     workflows:[workflow("woodpecker";["clone","build","unit","browser-1","browser-2",
       "browser-3","browser-4","video-cut","lighthouse"]),
       workflow("seed-site";["clone","postgres","valkey","install","check","integration"])]}
    | '"${2:-.}" > "$HOME/$1"
}

tick() {
  echo "Testing $1"
  local code=0
  bash "$script" || code=$?
  if [[ ${3:-0} == 0 ]]; then
    [[ $code == 0 ]]
  else
    [[ $code != 0 ]]
  fi
  jq -e --arg sha "$SHA" --arg result "$2" '.main==$sha and .runs[$sha].result==$result' "$state" >/dev/null
}

# Check the output byte for byte and count every remote call, even on errors.
query() {
  echo "Testing $1"
  local expected=$2 request=$3 code=0
  shift 3
  : > "$HOME/requests"
  bash "$script" "$@" > "$HOME/output" || code=$?
  if [[ -n $expected ]]; then
    [[ $code == 0 ]]
    printf '%s\n' "$expected" | cmp - "$HOME/output"
  else
    [[ $code != 0 && ! -s $HOME/output ]]
  fi
  [[ $(cat "$HOME/requests") == "$request" ]]
}

pipeline 1
first=$SHA
pipeline 2
second=$SHA
pipeline 3
third=$SHA
printf '%s\n' "$third" "$second" "$first" > "$HOME/history"
query "missing snapshot stays missing" "" "" --latest
[[ ! -e $dir ]]
mkdir -p "$dir"
echo '{' > "$state"
query "broken JSON" "" "" --latest
echo '{"runs":{}}' > "$state"
query "no passes" "" "" --latest
jq -n --arg a "$first" --arg b "$second" --arg c "$third" '
  {runs:{($a):{result:"pass",id:1,number:1,since:1},
         ($b):{result:"pass",id:2,number:2,since:(now|floor)},
         ($c):{result:"pending"}}}' > "$HOME/good"
cat "$HOME/good" "$HOME/good" > "$state"
query "multiple snapshots" "" "" --latest
cp "$HOME/good" "$state"
query "unknown mode" "" "" --other
query "extra argument" "" "" --latest "$first"
query "missing SHA" "" "" --verify
query "empty SHA" "" "" --verify ""
query "short SHA" "" "" --verify "${first:0:8}"
touch "$HOME/git-error"
query "git failure after partial history" "" "" --latest
unlink "$HOME/git-error"
printf '%s\n' "$third" "$second" > "$HOME/history"
query "off main" "" "" --verify "$first"
pipeline 4
printf '%s\n' "$SHA" "$third" "$second" "$first" > "$HOME/history"
query "absent exact run" "" "" --verify "$SHA"
query "pending exact run" "" "" --verify "$third"
for field in id number since; do
  for value in null 0 1.5 '"2"'; do
    jq --arg sha "$second" --arg key "$field" --argjson v "$value" \
      '.runs[$sha][$key]=$v' "$HOME/good" > "$state"
    query "invalid $field $value prevents poll" "" "" --latest
  done
done
cp "$HOME/good" "$state"
read2=repos/3/pipelines/2
unlink "$HOME/2"
query "missing pipeline" "" "$read2" --latest
for change in '.status="failure"' '.status="running"' '.created-=120' \
  '.commit=("f"*40)' 'del(.workflows[1])' '.id=1'; do
  pipeline 2 "$change"
  query "invalid proof $change never falls back" "" "$read2" --latest
done
pipeline 2
touch "$HOME/offline"
query "offline verification" "" "$read2" --verify "$second"
unlink "$HOME/offline"
exec 9< "$dir"
flock -n 9
query "latest follows main order past untested and pending commits" "$second" "$read2" --latest
pipeline 1 '(.created,.finished,.workflows[].children[].finished)=10'
query "exact historical pass" "$first" repos/3/pipelines/1 --verify "$first"
cmp "$HOME/good" "$state"
exec 9<&-
unlink "$state"

pipeline 1 '.status="running"'
tick "changed main dispatches" pending
tick "unchanged main waits" pending
pipeline 2
flock "$dir" bash "$script"
[[ $(wc -l < "$HOME/posts") == 1 ]]
jq -e '.runs|length==1' "$state"
touch "$HOME/offline"
tick "poll outage retains both runs" error 1
unlink "$HOME/offline"
tick "same SHA retries reads and passes both workflows" pass
jq -e '[.runs[].result]|sort==["pass","pending"]' "$state"
[[ $(wc -l < "$HOME/posts") == 2 ]]
old=$SHA
pipeline 1
SHA=$old
tick "older pending pipeline completes" pass
jq -e '.runs|all(.result=="pass")' "$state"

pipeline 3 'del(.workflows[1])'
tick "partial suite opens one issue" failed 1
[[ $(cat "$HOME/events") == create ]]
pipeline 4 '.workflows[1].children[1].state="skipped"'
tick "skipped service updates it" failed 1
tick "same failure stays quiet" failed 1
[[ $(cat "$HOME/events") == $'create\nupdate' ]]
pipeline 5
tick "recovery closes it" pass
pipeline 6 '.status="failure"'
touch "$HOME/list-error"
tick "issue outage retains failure" failed 1
unlink "$HOME/list-error"
tick "later failure opens another issue" failed 1
[[ $(cat "$HOME/events") == $'create\nupdate\nclose\ncreate' ]]

pipeline 7 '.workflows[0].children[3].pipeline_id=1'
tick "foreign step fails" failed 1
pipeline 8 '.workflows[1].children=null'
tick "malformed response fails" failed 1
pipeline 9 '.commit=("a"*40)'
tick "moving main cannot credit another SHA" failed 1
pipeline 10 '.workflows[0].children[4].exit_code=1'
tick "failed browser shard fails" failed 1
pipeline 11
touch "$HOME/uncertain"
tick "lost dispatch response leaves a claim" unknown 1
unlink "$HOME/uncertain"
tick "uncertain POST never repeats" unknown 1
[[ $(wc -l < "$HOME/posts") == 11 ]]
pipeline 12
export DISPATCH_SHA=$SHA
printf -v SHA '%040x' 13
report=$(bash "$script")
echo "$report"
[[ $report == "$DISPATCH_SHA pass" ]]
jq -e --arg sha "$SHA" '.runs[$sha]==null' "$state"
SHA=$DISPATCH_SHA
tick "main changed before dispatch credits the actual SHA only once" pass
[[ $(wc -l < "$HOME/posts") == 12 ]]
echo "Hourly scheduler tests passed"
