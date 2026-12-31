#!/usr/bin/env bash
# One trusted workstation owns dispatch, completion records and failure reports.
set -euo pipefail
umask 077
unset WOODPECKER_SERVER
api=$HOME/sync/code/dotfiles/tools/woodpecker-api.sh
repo=spy4x/antonshubin.com
dir=$HOME/.local/state/anton-hourly
state=$dir/runs.json

# Bind every step, including services, to the pipeline returned by the POST.
poll() {
  "$api" "repos/3/pipelines/$number" | jq -ser --arg sha "$sha" --argjson run "$run" '
    def fresh: type=="number" and . >= $run.since-60 and . <= now+60;
    def steps:
      {"woodpecker":["clone","build","unit","browser-1","browser-2","browser-3","browser-4",
                     "video-cut","lighthouse"],
       "seed-site":["clone","postgres","valkey","install","check","integration"]};
    def workflow:
      .name as $name | .state=="success" and .pipeline_id==$run.id and
      (.children|type=="array" and (map(.name)|sort)==(steps[$name]|sort) and
        all(.pipeline_id==$run.id and .state=="success" and .exit_code==0 and (.finished|fresh)));
    try (
      if length!=1 then "failed" else .[0] |
      if .number!=$run.number or .id!=$run.id or .commit!=$sha or .branch!="main" or
         .ref!="refs/heads/main" or .event!="cron" or .cron!="hourly" or (.created|fresh|not)
      then "failed"
      elif .status=="pending" or .status=="running" or .status=="blocked" then "pending"
      elif .status=="success" and (.finished|fresh) and
           (.workflows|type=="array" and (map(.name)|sort)==(steps|keys) and all(workflow))
      then "pass" else "failed" end end
    ) catch "failed"'
}

if (( $# )); then
  if [[ $# == 1 && $1 == --latest ]]; then
    target=
  elif [[ $# == 2 && $1 == --verify && $2 =~ ^[0-9a-f]{40}$ ]]; then
    target=$2
  else
    echo "Usage: $0 [--latest | --verify FULL_SHA]" >&2
    exit 2
  fi

  # Choose once in Git order. A broken proof must not select an older run.
  run=$(git rev-list --first-parent refs/remotes/origin/main |
    jq -Rsec --slurpfile state "$state" --arg target "$target" '
      select($state|length==1) | $state[0].runs as $runs |
      first(split("\n")[] | select(.!="" and ($target=="" or .==$target)) |
        . as $sha | $runs[$sha] | select(.result=="pass") | . + {$sha}) |
      select([.id,.number,.since]|all(type=="number" and .>0 and floor==.))')
  sha=$(jq -er .sha <<< "$run")
  number=$(jq -er .number <<< "$run")
  result=$(poll)
  [[ $result == pass ]]
  echo "$sha"
  exit 0
fi

mkdir -p "$dir"
exec 8< "$dir"
flock -n 8 || exit 0

save() {
  jq -cse 'select(length==1) | .[0] | select(.runs|type=="object")' "$state" |
    jq -ce "$@" > "$state.tmp"
  sync "$state.tmp"
  mv "$state.tmp" "$state"
  sync "$dir"
}
if [[ ! -e $state ]]; then
  echo '{"runs":{}}' > "$state.tmp"
  mv "$state.tmp" "$state"
fi

main=$(gh api "repos/$repo/git/ref/heads/main" | jq -ser '
  select(length==1) | .[0] | select(.ref=="refs/heads/main" and .object.type=="commit") |
  .object.sha | select(test("^[0-9a-f]{40}\\z"))')
save --arg sha "$main" '.main = $sha'
if [[ $(jq '.main as $sha | .runs|has($sha)' "$state") == false ]]; then
  cron=$("$api" repos/3/cron | jq -ser '
    select(length==1) | .[0] | map(select(.name=="hourly")) | select(length==1) | .[0] |
    select(.repo_id==3 and .branch=="main" and .enabled==false) |
    .id | select(type=="number" and .>0 and floor==.)')
  # Persist before POST. An interrupted write may already have started a run.
  save '.runs[.main]={since:(now|floor),result:"unknown"}'
  if run=$("$api" "repos/3/cron/$cron" -X POST | jq -cse '
    select(length==1) | .[0] | select([.number,.id]|all(type=="number" and .>0 and floor==.)) |
    select(.commit==null or (.commit|test("^[0-9a-f]{40}\\z"))) |
    {number,id,commit,result:"pending"}'); then
    # A merge can land between reading main and starting its branch cron.
    save --argjson run "$run" '
      .runs[.main] as $claim | del(.runs[.main]) |
      .main=($run.commit // .main) |
      .runs[.main] //= ($claim + ($run|del(.commit)))'
  fi
fi

outstanding=$(jq -r '.runs|to_entries[] |
  select(.value.result=="pending" or .value.result=="error") | .key' "$state")
while read -r sha; do
  [[ -n $sha ]] || continue
  run=$(jq -c --arg sha "$sha" '.runs[$sha]' "$state")
  number=$(jq -er .number <<< "$run")
  result=$(poll) || result=error
  save --arg sha "$sha" --arg result "$result" '.runs[$sha].result = $result'
done <<< "$outstanding"

# Only touch an issue carrying this scheduler's signature. Retry unsent reports.
failures=$(jq -r '.runs|to_entries[] | select(.value.reported!=true and
  (.value.result=="failed" or .value.result=="unknown")) |
  "- `\(.key)` " + (if .value.number then
    "[Woodpecker](https://ci.antonshubin.com/repos/3/pipeline/\(.value.number))"
    else "Dispatch unconfirmed" end)' "$state")
result=$(jq -r '.runs[.main].result' "$state")
jq -r '"\(.main) \(.runs[.main].result)"' "$state"
if [[ -n $failures || $result == pass ]]; then
  title="Hourly checks failed on main"
  marker='<!-- anton-hourly -->'
  issue=$(gh issue list --repo "$repo" --author spy4x --label p1-critical --limit 100 \
    --json number,title,body,author | jq -ser --arg title "$title" --arg marker "$marker" '
      select(length==1) | .[0] | select(type=="array" and length<100 and
        all((.title|type=="string") and (.number|type=="number" and .>0 and floor==.)
            and (.body|type=="string") and (.author.login|type=="string"))) |
      map(select(.author.login=="spy4x" and .title==$title and
        (.body|startswith("<!-- agent -->\n<!-- issue-origin ") and
          (split("\n")[2]==$marker)))) | select(length<=1) | .[0].number // 0')
  if [[ -n $failures ]]; then
    if [[ $issue == 0 ]]; then
      {
        echo '<!-- agent -->'
        echo '<!-- issue-origin {"v":1,"provider":"unknown","model":"unknown","effort":"unknown","actor":"background","trigger":"other","why":"Hourly checks could not confirm main."} -->'
        echo "$marker"
        printf '\nThe hourly suite could not confirm these commits. Check the pipeline and repair the failing checks or reconcile the dispatch.\n\n%s\n' "$failures"
      } | gh issue create --title "$title" --repo "$repo" --label p1-critical --body-file -
    else
      printf '<!-- agent -->\n\n%s\n' "$failures" |
        gh issue comment "$issue" --repo "$repo" --body-file -
    fi
    save '(.runs[] | select(.result=="failed" or .result=="unknown")).reported=true'
  elif [[ $issue != 0 ]]; then
    gh issue close "$issue" --repo "$repo"
  fi
fi
[[ $result == pass || $result == pending ]]
