#!/usr/bin/env bash
set -euo pipefail

# Install this file as both clients. Unexpected requests never reach a real API.
case ${0##*/} in
  gh)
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
