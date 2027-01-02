# Deploy

## Release gate

Use the [hourly runner](testing.md#hourly-checks-on-changed-main) for every
release. Only this machine and user share the release lock and the saved
Woodpecker runs. Never run a historical checkout's deploy command.

- The daily service runs `deno task deploy`. To run it manually, use
  `systemctl --user start anton-deploy.service`. The newest recorded full pass
  on the first-parent history of main must still pass a fresh pipeline read.
- For an urgent hotfix, use a separate clean checkout at the current tip of
  `origin/main` on the same runner. Fetch main, update the checkout, install
  with `deno install --frozen` and run `deno task env:decrypt`. Run
  `deno task deploy --hotfix FULL_SHA` with the exact 40-character merged
  commit. It needs the same full hourly pass. The old `--older-commit` flag is
  refused.

The command waits up to 30 minutes for the deploy lock. Under that lock it
fetches main, requires a clean runner at its tip and calls the runner's
`scripts/hourly-main.sh` with `--latest` or `--verify FULL_SHA`. It prepares a
temporary detached worktree at the result, even for a commit predating the gate.
All deploy code and safeguards come from the runner. Only the files being
checked and uploaded come from that worktree.

Before the first server write (the rollback snapshot), the command checks the
payload's clean HEAD, fetches again and repeats verification for the chosen
commit (`--verify <chosen sha>`) from the same runner revision rather than
calling `--latest` again. A newer pass recorded in between does not stop the
release (the newer commit waits for the next release), while a missing, failed,
partial, stale, changed or malformed proof for the chosen commit still stops the
release without falling back. It reads `BUILD_ID` directly from the running web
container and requires one unambiguous Git object. Both commits must appear on
main's first-parent chain. Equal or older candidates exit successfully without
writing. An unreadable or uncertain live version stops the release. The public
worker is used for purge and post-release checks only.

### Install and undo

After merge, from the current main checkout on the hourly runner, set up a
dedicated linked checkout. The user service needs unattended SSH access to Git
and production, the hourly runner's API access and Deno in `~/.deno/bin`. Keep
this checkout reserved for the service.

```bash
git fetch origin main
git worktree add --detach ~/.local/state/anton-deploy FETCH_HEAD
install -Dm644 -t ~/.config/systemd/user scripts/anton-deploy.service scripts/anton-deploy.timer
systemctl --user daemon-reload
systemctl --user enable --now anton-deploy.timer
systemctl --user list-timers anton-deploy.timer
journalctl --user -u anton-deploy.service
```

The timer runs at local midnight and catches up after downtime. Enabling it can
start a release immediately. The service fast-forwards the checkout and checks
it against fetched main before invoking Deno, and sets
`OnFailure=notify-failed@%n.service` so a failed release notifies the owner. To
test without a server, run `bash scripts/deploy-gate.test.sh` and
`bash scripts/hourly-main.test.sh` from the repository root.

To undo scheduling, disable the timer, let any active service finish and check
for local changes before removing the dedicated checkout. This leaves production
and hourly verification alone.

```bash
systemctl --user disable --now anton-deploy.timer
systemctl --user status anton-deploy.service
unlink ~/.config/systemd/user/anton-deploy.timer
unlink ~/.config/systemd/user/anton-deploy.service
systemctl --user daemon-reload
git worktree remove ~/.local/state/anton-deploy
```

## Deploy command

The lock of a killed deploy frees itself. The lock file is
`~/.local/state/seed-deploy/cloudlab%3Aapps%2Fantonshubin.com.lock`. A deploy
from another machine or user is not covered. A deploy killed with `SIGKILL` can
leave its `ssh` child working on the server; that is accepted. A dead ssh
connection does not hang the deploy: the call gives up after 10 seconds while
connecting, or after about 75 seconds of silence (`scripts/ssh-options.ts`), and
the deploy ends, which frees the lock.

The script passes the verified payload's abbreviated hash to the remote build as
`BUILD_ID`, which `routes/sw.js.ts` prints in the retired worker script, where
the deploy reads it back (see "Cloudflare purge"). Nothing is written back to a
tracked file, so `git status` is clean before and after a deploy.

The Dockerfile also runs the build with `DENO_DEPLOYMENT_ID=$BUILD_ID`. Fresh
versions assets with a build id in two places: the server HTML
(`?__frsh_c=<id>`) and the client bundle, which rewrites `src` and `srcset` on
hydration. It reads the id from that variable or from git, else picks a random
one for each side; the image has no `.git`, so without the variable the two
differ and every hydrated image downloads twice (#593). Pictures under `/img/`
carry their own content version instead of the build id
([cache-control.md](cache-control.md) "Picture versions"); stylesheets, scripts
and the files under `/video/` still carry it.

Once `/sw.js` serves the new build, the deploy reads `https://<domain>/tools`
(with its own query string) and its `/assets/client-entry-*.js`, and fails
unless every `__frsh_c` and the script both carry `BUILD_ID`
(`scripts/build-id-check.ts`). Unlike the purge, this step fails closed: after
three tries a few seconds apart, an unreachable page fails the deploy too, and
it rolls back (see "Roll back").

After that step passes, the deploy asks once for every page the live
`/sitemap.xml` lists, past Cloudflare's cache, and prints how many answered 200
or a warning naming each that did not (`scripts/sitemap-check.ts`, #1121). It
only warns: a failing page never rolls the deploy back or fails it.

After the source and env checks, the deploy loads every blog post as the server
does (`scripts/posts-check.ts`, #928). A post that fails, such as one whose
cover file is missing under `static/`, stops the deploy before it reaches the
server, instead of swapping in a container that crashes at start.

Before the rsync, the deploy writes the gitignored `lib/sitemap-lastmod.json`
(each sitemap page's newest source commit date, `scripts/sitemap-lastmod.ts`,
#495) and removes it after, also when the rsync throws or the deploy gets
Ctrl-C, SIGTERM or SIGHUP (`scripts/sitemap-dates-file.ts`); if the write fails,
it warns and the deploy goes on with a sitemap that dates only the posts and
`/blog`.

In the temporary worktree the runner decrypts the selected settings and compares
`.env.prod` with the committed `.env.prod.age` (`scripts/deploy-env-check.ts`,
#1132). It refuses a `.env.prod` that is missing or differs, and names the keys
that differ, never a value. It also stops when `.env.prod.age` is missing, holds
an unencrypted value or does not decrypt. To release a settings change, encrypt
it with `deno task env:encrypt`, merge it and wait for its full pass.

## Roll back

A deploy that fails anywhere from the first upload to the build id check puts
the running version back by itself and still exits with an error: a failed
upload or build, a failed change of `data/`'s owner ("Subscriber data"), a
container that does not become healthy within 90 s (`compose.yml`'s health
check), a `/sw.js` that does not serve the new build, or a failed build id
check. It prints which version is live, or that the site is not confirmed up. To
roll back by hand, disable the daily timer, let the service finish and reserve
the same lock on the hourly runner. Keep the timer disabled until the faulty
release has been fixed or reverted and verified. In one shell:

```bash
(
exec 8>>~/.local/state/seed-deploy/cloudlab%3Aapps%2Fantonshubin.com.lock || exit 1
flock -n 8 || exit 1
ssh -o ConnectTimeout=10 -o ServerAliveInterval=15 -o ServerAliveCountMax=4 cloudlab 'cd ~/apps/antonshubin.com && docker image inspect --format "{{.Id}}" antonshubincom-web:previous && cp -p ~/.local/state/antonshubin-deploy/compose.yml ~/.local/state/antonshubin-deploy/.env.prod . && docker tag antonshubincom-web:previous antonshubincom-web:latest && docker compose -p antonshubincom --env-file .env.prod up -d --no-build --wait --wait-timeout 90'
)
```

It restores the version that ran before the last deploy: its image, its
`compose.yml` and its `.env.prod`. After another deploy the older one is gone.
`data/` is not touched. Changed pictures stay at Cloudflare's edge until you
purge them by hand (below) or the next deploy does.

The server keeps these in `~/.local/state/antonshubin-deploy/`, outside the app
folder, which the upload overwrites and the image is built from. Before each
upload the deploy tags the running image `antonshubincom-web:previous` and
copies the two files there, but only while the container is healthy (or has no
health check); otherwise the last good ones stay. After a successful deploy it
removes this project's untagged images. The logic is
`scripts/deploy-rollback.ts`.

## Cloudflare purge after a deploy

Cloudflare sits in front of production. While the container restarts, Traefik
answers 404 for a few seconds, and Cloudflare once cached that 404 for `/sw.js`
for minutes (#268). Files under `static/` (`/img/*`, favicons, `/manifest.json`)
are cached at the edge for days, so a replaced image kept showing the old one.

There is no service worker (#285). `/sw.js` is a small script that deletes the
caches of the old worker and unregisters itself; it stays for browsers that
still hold that worker, until about January 2027, and is also what the deploy
polls to learn which build is live.

The 404 comes from Traefik, not from the app, so the app cannot label it
uncacheable. Two guards cover it. The purge below removes `/sw.js` from the edge
right after a deploy. And one Cloudflare rule outside the repo keeps the edge
from storing it at all: Rules, Cache Rules, "URI Path equals `/sw.js`", cache
eligibility "Bypass cache". Check with `curl -sI https://antonshubin.com/sw.js`
right after a deploy: `cf-cache-status` must be `DYNAMIC` or absent, never a
`HIT` on a 404. Order it after any existing Cache Rule that matches `*.js`, or
that rule wins. The rule is a manual step; whoever sets it up ticks it here.

So once the new build has passed its checks, `scripts/deploy.ts`:

1. Works out which `static/` files changed, from two commits. Before uploading
   anything it read the live `/sw.js`, whose cache name holds the build id that
   was live, and the server's `purged-build` file, which holds the last build
   whose purge succeeded. The step runs
   `git diff --name-only --no-renames <id>
   <this id> -- static/` for each and
   takes every file either lists. An id it does not know (a `dev` build, a 404,
   or a commit this clone lacks) is left out; with neither it says so and purges
   `/sw.js` only. The diff uses the committed `HEAD`, which matches the upload
   because the deploy refuses uncommitted changes.
2. Purges `https://<domain>/sw.js` plus each changed file's URL (`static/x` is
   served at `/x`) through Cloudflare's purge-by-URL API, 30 URLs per call. The
   zone id is looked up by name (`antonshubin.com`). Only the apex is purged:
   `www.antonshubin.com` answers every path with a redirect to the apex.
3. Writes this build id to `purged-build`. After a skipped or failed purge, or a
   commit git could not diff, it stays, so the next deploy purges those files.

After a rollback the same purge runs from the failed build to the restored one,
once the site serves it again.

Every failure in this step (no token, network, API error, timeout) prints a
warning and does not fail the deploy. Each request has its own limit: 5 s for a
read of `/sw.js`, 10 s for each Cloudflare API call. The step lives in
`scripts/cloudflare-purge.ts` (`purgeAfterDeploy()`), with its git runner, token
reader, record writer, `fetch` and purge client passed in, so its tests need no
network. The Cloudflare calls themselves (zone lookup, batches of 30, redacted
errors) are `purgeUrls` from `jsr:@spy4x/integrations/cloudflare`, pinned in
`deno.json`. Neither prints the token or the request headers.

The token is `CLOUDFLARE_API_TOKEN` (Zone Read and Cache Purge on the zone). The
script takes it from the environment, else from `.env.deploy` in the checkout.
`.env.deploy` is gitignored; its encrypted copy `.env.deploy.age` is committed
and `deno task env:decrypt` restores it. It stays on the deploying machine:
`.dockerignore`'s `.env.*` keeps it out of the source rsync, and the env-file
rsync names only the target's env file. `scripts/deploy.test.ts` guards both.
`.env.deploy.example` lists the key. The same file holds `DEVTO_API_KEY`, which
`deno task publish:blog` reads locally for the Dev.to article
(`scripts/devto.ts`).

To purge by hand, in the Cloudflare dashboard: antonshubin.com → Caching →
Configuration → Custom Purge → URL.

## Live Lighthouse after a deploy

Last, the deploy starts `scripts/lighthouse/live.ts`
(`deno task lighthouse:live`) as the transient user unit
`antonshubin-lighthouse-live` (`systemd-run --user`, stopped after 45 minutes at
most) and does not wait for it. It measures every page of
`scripts/lighthouse/lighthouserc.json` on the live site, first in the mobile and
then in the desktop profile, about 15 to 20 minutes in all, with the budget and
the retry of docs/testing.md. A new deploy stops a check still running, and so
does the 45-minute deadline: the stopped check removes its scratch folder and
pushes "could not measure, stopped" through NTFY before it exits, with the miss
or error of a profile that had already finished. Follow it with
`journalctl --user -u antonshubin-lighthouse-live -f`; the reports are in
`.lighthouseci/live/mobile/` and `.lighthouseci/live/desktop/`.

It fails open: if `systemd-run` or Chromium is missing the deploy only warns,
and the script itself exits 0 unless it is stopped. A page below budget, or a
profile that could not be measured, is pushed through NTFY; for a crash, the
push holds the runner's first `error:` line. That needs `NTFY_URL`, `NTFY_TOPIC`
and `NTFY_TOKEN` in `.env.deploy` or the environment (the keys are in
`.env.deploy.example`); without them it only logs that it skipped the push. The
check the deploy starts reads them from `.env.deploy` only: variables exported
in the deploy's shell do not reach the systemd unit.

## Subscriber data

The newsletter list is one file, `data/subscribers.json`. It lives on the host,
not in the container: `compose.yml` bind-mounts the app directory's `data/` at
`/app/data`, so the container that every deploy recreates never holds the only
copy. The newsletter's per-post sent log, `data/newsletter-log.json`, sits in
the same directory and is kept and backed up the same way (docs/newsletter.md),
together with its journal, `newsletter-log.json.journal`, which holds the
recipients recorded since the last rewrite from `@spy4x/server` 1.84.0 on.

On cloudlab the file is `~/apps/antonshubin.com/data/subscribers.json`.

Next to it the site keeps `subscribers.json.lock` (the write lock; harmless,
leave it) and, only after it found the list unparseable,
`subscribers.json.invalid`: a copy of the text it refused. While the list does
not parse, subscribing and unsubscribing answer 500 and the log says why; repair
`subscribers.json` (or restore it, below), then delete the `.invalid` copy.
After editing it as root, give it back to the site's user (below).

Three things keep it there:

- `scripts/deploy.ts` excludes `/data/` from its `rsync --delete`, and rsync
  never deletes or overwrites an excluded path. `.dockerignore` lists `/data/`
  too, so a local copy never ends up in the image.
- The site runs as the image's `deno` user (uid 1993), not as root. On every
  deploy, after the build and before the new container starts, a one-off root
  container gives `data/` and everything in it to that user
  (`scripts/deploy-rollback.ts`, `upCommand`). `mkdir -p data` runs first, so a
  new host gets the directory too.
- The mount carries `:z`. SELinux is enforcing on cloudlab; `:z` relabels the
  directory `container_file_t` so the container may write to it.

So the files on the host belong to uid 1993: read them with `sudo cat`. A file
you create or replace there as root must be given back, or the site may be
unable to write it. `data/` itself has the right owner after a deploy, so copy
it from there:

```bash
DATA=~spy4x/apps/antonshubin.com/data
chown -R --reference="$DATA" "$DATA" # in a root shell
```

### Stored briefs

`/api/lead` writes each brief to `data/leads/<id>.json` (`receivedAt` and
`lead`; `LEADS_DIR` overrides the directory) before it answers the visitor, and
deletes the file once the relay accepts the mail (`lib/lead-outbox.ts`). The
directory is in the same bind-mounted, backed-up directory as the list.

Clients can send a UUID in the optional `Idempotency-Key` header on
`POST /api/lead`. Reuse it when retrying the same brief. The route lowercases
the UUID and rejects empty, repeated or malformed keys with 400 before counting
the request toward the client limit. Valid retries count toward that limit. The
form keeps a UUIDv7 in memory for unchanged retries, even as the time on the
page changes. Submitting different fields or reloading starts a new brief.

When given a submission ID, the outbox joins simultaneous retries and recognizes
the last 4096 successful submissions for up to 24 hours in this process. It
keeps a digest of the ID and validated brief so edits still go through. An
expired digest can stay in memory until reuse, eviction or restart. A retry
after a restart, expiry or eviction can send another copy. Without an ID each
request is independent.

A file that stays means the mail has not gone out. The site retries it at every
start, then after 1, 5, 15 and 60 minutes, then hourly, and logs each failure
without the brief. To read one, use `sudo cat`; delete it only after you have
answered it by hand. A file the site cannot parse is logged by name and left.

A brief can arrive twice if the site stops between the relay accepting it and
the file being deleted. The directory holds at most 10 MB (`LEADS_MAX_BYTES`
overrides). At the cap, on a failed write, or when a save waits a second behind
another write or finds 32 saves already queued, the site tries mail while the
visitor waits. A write that has started runs to completion before any fallback.
The visitor gets an error if neither storage nor mail succeeds.

The site mails at most 10 briefs an hour and 30 a day, all visitors together. A
brief over that is stored as usual, the visitor is told it was received, and it
is mailed at the first retry after the limit has room, oldest first. A brief
over the limit that cannot be stored is answered as lost. The counts live in
memory, so a restart clears them.

With `NTFY_URL` and `NTFY_TOPIC` set (`NTFY_TOKEN` if the server asks), the site
pushes an alert when briefs are waiting, when one is lost and when the mail
limit is reached, each at most once a day. The alert never holds anything the
visitor typed.

### Shared mail password

Three senders share the `noreply@antonshubin.com` mailbox and its one password:

- mig, the booking scheduler: `SMTP_PASSWORD` in rostok's
  `servers/cloud/configs/mig.env`;
- Healthchecks: `HEALTHCHECKS_SMTP_PASSWORD` in rostok's `servers/cloud/.env`;
- Vaultwarden: `VAULTWARDEN_SMTP_PASSWORD` in rostok's `servers/cloud/.env`.

This site left that login (#364): it sends as
`Anton Shubin <hi@antonshubin.com>` with its own login, `site@antonshubin.com`,
which Stalwart lets send only as `hi@antonshubin.com` (spy4x/homelab#334;
`SMTP_FROM`, `SMTP_USERNAME`, `SMTP_PASSWORD` in its production env). Replies
reach Anton, the mail server's log names this site as the sender, and a rotation
of the noreply password no longer touches it. Rotate the noreply password in the
three places above together, or the ones left behind stop mailing. Rostok's
`stacks/mig/README.md`, "Rotate the SMTP password", holds the full list and the
steps.

Each mail from `/api/subscribe`, `/api/lead` and `/subscribe/confirm` carries an
`X-Request-Id` header. Run
`journalctl CONTAINER_NAME=antonshubincom-web | grep <id>` on cloudlab to find
the `[request]` line with the visitor's address and the answer, and the
`[email:smtp]` line of each mail that request sent ("Server log" below).

### Server log

`compose.yml` sends the web container's log to cloudlab's journal (`journald`),
so it outlives the container a deploy replaces. `docker logs antonshubincom-web`
shows only the running container; older lines need
`journalctl CONTAINER_NAME=antonshubincom-web` on cloudlab (add
`--since "2 days ago"`, or `| grep <id>`). The journal is shared with the
server's system services (other containers keep their own logs) and drops its
oldest lines at 500 MB, about three weeks on 2026-12-25. `/privacy` states this,
so change them together.

A failed page logs `[error] <method> <path> requestId=<id>` and the error
(`lib/error-log.ts`), and the error page shows the same id. To trace a code a
visitor sends, `grep -A 20` it in the journal: the lines below hold the stack.

### Backup

cloudlab's nightly restic job (root's crontab, 19:00 UTC) runs
`/home/spy4x/rostok/backup-runner/scripts/backup/+main.ts` with the env files
`/home/spy4x/apps/rostok/.env.root` and `/home/spy4x/apps/rostok/.env`. It backs
up `~/apps/antonshubin.com/data` into the `antonshubin` repository under
`~/cloudlab/sync/cloud-light-backups/`, and keeps 7 daily, 4 weekly and 3
monthly snapshots.

The job's config is `servers/cloud/configs/backup/antonshubin.backup.ts` in the
rostok checkout (untracked, per-server state), which rostok's deploy copies to
`~/apps/rostok/configs/backup/` on cloudlab. It does not stop the container: the
files are small and written only on a subscribe, an unsubscribe, a brief or a
newsletter send, so a torn snapshot is unlikely and the previous night's one
would still be good.

The job reports to NTFY and healthchecks. To see this repository's last run:

```bash
ssh cloudlab 'grep antonshubin ~/backup.log | tail -5'
```

Restore on cloudlab, as root: the job runs as root and owns the repository. Open
a root shell with `ssh -t cloudlab sudo -i`. The site's container must be
running, because the script that merges the list runs in it: on a new host,
deploy first. Never copy a backup over the list itself: that puts back everyone
who unsubscribed since, and the next newsletter mails them (#1099).

```bash
# .env.root is not valid shell, so read the one value instead of sourcing it
export RESTIC_PASSWORD="$(grep '^BACKUPS_PASSWORD=' ~spy4x/apps/rostok/.env.root | cut -d= -f2-)"
REPO=~spy4x/cloudlab/sync/cloud-light-backups/antonshubin
restic -r "$REPO" snapshots
restic -r "$REPO" restore latest --target /tmp/antonshubin-restore
# A snapshot taken before 2026-10-12 holds the data under the old path:
# SRC=/tmp/antonshubin-restore/home/spy4x/cloudlab/apps/antonshubin.com/data
SRC=/tmp/antonshubin-restore/home/spy4x/apps/antonshubin.com/data
DST=~spy4x/apps/antonshubin.com/data
LIST="$DST/subscribers.json"
cp "$SRC/subscribers.json" "$LIST.restore"
# Only if the current list does not parse, move it aside under the site's lock:
# flock "$LIST.lock" mv "$LIST" "$LIST.damaged"
# The record of who unsubscribed, only if the host lost it: its own is newer.
if [ -f "$SRC/subscribers.json.unsubscribed" ] &&
  [ ! -f "$LIST.unsubscribed" ]; then
  flock "$LIST.lock" \
    cp -n "$SRC/subscribers.json.unsubscribed" "$LIST.unsubscribed"
fi
# Snapshot older than about three days: do "An older snapshot" below first.
# This adds the backup's rows to the list and leaves out whoever unsubscribed.
# On an error, stop here and fix what it names, then run it again.
# The script runs as the site's user, so first give it what root created above.
chown -R --reference="$DST" "$DST"
docker exec -i antonshubincom-web \
  deno run -A scripts/restore-subscribers.ts data/subscribers.json.restore &&
  rm -f "$LIST.restore" "$LIST.restore.invalid"
# The sent log only if it was lost too: last night's copy would forget a post
# announced since then, and a later publish:blog run would mail it again.
# From @spy4x/server 1.84.0 the newest recipients sit in the log's journal,
# newsletter-log.json.journal, until the next rewrite: restore it with the log,
# unless the host still has one, which is newer than the backup.
if [ -f "$SRC/newsletter-log.json" ] &&
  [ ! -f "$DST/newsletter-log.json" ]; then
  cp "$SRC/newsletter-log.json" "$DST/newsletter-log.json"
  [ -f "$SRC/newsletter-log.json.journal" ] &&
    [ ! -f "$DST/newsletter-log.json.journal" ] &&
    cp "$SRC/newsletter-log.json.journal" "$DST/newsletter-log.json.journal"
fi
# The site writes the sent log too.
chown -R --reference="$DST" "$DST"
rm -rf /tmp/antonshubin-restore
```

The app reads the file on every request, so no restart is needed. The script
prints counts only, keeps every row that is on the current list, and changes
nothing when run again. If you moved a damaged list aside, look in it for
sign-ups newer than the snapshot before you delete it.

**What no file records.** While the list is missing or does not parse, the site
cannot unsubscribe anyone, so restore soon. If the host lost both the list and
`subscribers.json.unsubscribed`, an unsubscribe made after the last snapshot is
recorded nowhere, and that person is back on the list.

**An older snapshot.** Each unsubscribe drops the records that are more than
three days old, so the current record may miss people who left after an older
snapshot. Restore every newer snapshot to its own folder too, and before running
the script:

- Merge each one's `subscribers.json.unsubscribed` into the current record with
  the command below.
- Compare the addresses in `subscribers.json.restore` with each newer snapshot
  whose list still reads. An address missing from a newer list has unsubscribed:
  delete its row from `subscribers.json.restore`, unless a still newer list has
  it again.

```bash
# NEWER: the data folder of one newer snapshot. Needs jq; keeps the latest
# entry of each mark, because the site looks only at the first one it finds.
flock "$LIST.lock" sh -c 'jq -s "add | group_by(.mark) | map(max_by(.at))" \
  "$1" "$2" > "$1.new" && mv "$1.new" "$1"' \
  sh "$LIST.unsubscribed" "$NEWER/subscribers.json.unsubscribed"
chown -R --reference="$DST" "$DST"
```

**A damaged unsubscribe record.** The script refuses to run, and so does every
new sign-up. Do not delete the record. Repair a copy by hand (a JSON array of
`{ "mark": "...", "at": "<ISO date>" }`, keeping every entry you can read), move
it into place under `flock "$LIST.lock"`, and merge the backup's record into it
with the command above, which also gives the files back to the site's user. The
next unsubscribe on a damaged record keeps its text in
`subscribers.json.unsubscribed.invalid.<time>` and starts a new one, so if such
a file exists, merge its entries back the same way before a restore.

## Trusted proxy

`compose.yml` sets `TRUSTED_PROXIES` on `web` to Traefik's fixed address on the
`proxy` network (`172.18.255.254/32`, rostok's traefik stack
`TRAEFIK_PROXY_IP`). The app reads `X-Real-IP` only from that peer, because any
other container on `proxy` can reach port 8000 and forge it. If Traefik's
address changes and this value does not, every visitor shares Traefik's rate
limit bucket and the `[request]` log shows Traefik's address. Unset, `X-Real-IP`
is trusted from any peer (dev server and tests).

## Env files

| File            | Git       | Use                          |
| --------------- | --------- | ---------------------------- |
| `.env`          | ignored   | local dev                    |
| `.env.age`      | ignored   | local dev, encrypted (age64) |
| `.env.prod`     | ignored   | prod secrets                 |
| `.env.prod.age` | committed | encrypted (age64)            |
| `.env.example`  | committed | template                     |

Encryption is per value: `@spy4x/server/env-age64`
(https://jsr.io/@spy4x/server/doc/env-age64), run via `deno task env:encrypt` /
`deno task env:decrypt` / `deno task env:status`. No `sops` binary, no
`.sops.yaml`.

## Age key

```bash
deno task env:status   # keygen if none exists yet:
deno run --node-modules-dir=none --no-prompt -R -W=. jsr:@spy4x/server@1.187.0/env-age64/cli keygen
```

The key lives only in the main checkout's `.age/key.txt` (gitignored). Syncthing
replicates it as part of `~/sync/code`; keep an offline copy as well. A linked
git worktree needs no copy of its own: the module finds the main checkout's key
itself.

## Verify

```bash
ssh cloudlab 'docker ps --filter name=antonshubincom'
curl -I https://antonshubin.com
# data/ is a bind mount from the app directory, not the container's own layer
ssh cloudlab 'docker inspect antonshubincom-web --format "{{json .Mounts}}"'
```
