# Deploy

Review the pull request, merge it, then deploy from the default branch:

```bash
deno task deploy
```

The deploy uploads the working tree and labels it with `HEAD`, so before it
contacts the server it fetches `main` from `origin` and checks both
(`scripts/deploy-source-check.ts`, #1089). It stops on any change `git status`
shows, untracked files included, and on a `HEAD` that is not `origin/main`; a
git command that fails, the fetch included, stops it too. To deploy an older
commit of `origin/main` on purpose, check it out clean and run
`deno task deploy --older-commit`. That commit must itself contain this check,
or its older deploy script runs without one. The flag never allows uncommitted
changes or a commit that is not on `origin/main`.

Deploys started by one user on one machine run one at a time: a second one waits
up to 30 minutes for the first (`scripts/deploy-lock.ts`, #942). It reads the
posts, git HEAD, the live build id and the uploaded files after the wait. The
deploy script and its static imports load before it, so a merge that changes
them while a deploy waits takes effect from the next deploy. The sitemap and
live Lighthouse scripts load after it. The lock of a killed deploy frees itself.
The lock file is
`~/.local/state/seed-deploy/cloudlab%3Aapps%2Fantonshubin.com.lock`. A deploy
from another machine or user is not covered. A deploy killed with `SIGKILL` can
leave its `ssh` child working on the server; that is accepted.

The script reads the local commit hash and passes it to the remote build as
`BUILD_ID`, which `routes/sw.js.ts` prints in the retired worker script, where
the deploy reads it back (see "Cloudflare purge"). Nothing is written back to a
tracked file, so `git status` is clean before and after a deploy.

The Dockerfile also runs the build with `DENO_DEPLOYMENT_ID=$BUILD_ID`. Fresh
versions assets with a build id in two places: the server HTML
(`?__frsh_c=<id>`) and the client bundle, which rewrites `src` and `srcset` on
hydration. It reads the id from that variable or from git, else picks a random
one for each side; the image has no `.git`, so without the variable the two
differ and every hydrated image downloads twice (#593).

After the purge, the deploy reads `https://<domain>/tools` (with its own query
string) and its `/assets/client-entry-*.js`, and fails unless every `__frsh_c`
and the script both carry `BUILD_ID` (`scripts/build-id-check.ts`). Unlike the
purge, this step fails closed: an unreachable page fails the deploy too.

After that check, the deploy loads every blog post as the server does
(`scripts/posts-check.ts`, #928). A post that fails, such as one whose cover
file is missing under `static/`, stops the deploy before it reaches the server,
instead of swapping in a container that crashes at start.

Before the rsync, the deploy writes the gitignored `lib/sitemap-lastmod.json`
(each sitemap page's newest source commit date, `scripts/sitemap-lastmod.ts`,
#495) and removes it after, also when the rsync throws or the deploy gets
Ctrl-C, SIGTERM or SIGHUP (`scripts/sitemap-dates-file.ts`); if the write fails,
it warns and the deploy goes on with a sitemap that dates only the posts and
`/blog`.

Decrypt env before deploy if needed (it writes `.env.prod` and `.env.deploy`):

```bash
deno task env:decrypt
```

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

So after `docker compose up` succeeds, `scripts/deploy.ts`:

1. Waits about 60 s at most until `https://<domain>/sw.js` serves the new
   `BUILD_ID`. The check adds its own query string, so Cloudflare's cached copy
   does not answer it. On timeout it warns and purges anyway.
2. Works out which `static/` files changed. Before uploading anything it read
   the live `/sw.js`, whose cache name holds the build id that was live; the
   step runs `git diff --name-only --no-renames <that id> <this id> -- static/`.
   When that id is unknown (a `dev` build, a 404, or a commit this clone lacks)
   it says so and purges `/sw.js` only. The diff uses the committed `HEAD`,
   which matches the upload because the deploy refuses uncommitted changes.
3. Purges `https://<domain>/sw.js` plus each changed file's URL (`static/x` is
   served at `/x`) through Cloudflare's purge-by-URL API, 30 URLs per call. The
   zone id is looked up by name (`antonshubin.com`). Only the apex is purged:
   `www.antonshubin.com` answers every path with a redirect to the apex.

Every failure in this step (no token, network, API error, timeout) prints a
warning and the deploy still counts as successful. Each request has its own
limit: 5 s for a read of `/sw.js`, 10 s for each Cloudflare API call, so a
stalled server cannot hang the deploy before the upload or after it. The step
lives in `scripts/cloudflare-purge.ts` (`purgeAfterDeploy()`), with its git
runner, token reader, `fetch` and purge client passed in, so its tests need no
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
pushes "could not measure, stopped" through NTFY before it exits. Follow it with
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

Three things keep it there:

- `scripts/deploy.ts` excludes `/data/` from its `rsync --delete`, and rsync
  never deletes or overwrites an excluded path. `.dockerignore` lists `/data/`
  too, so a local copy never ends up in the image.
- The deploy runs `mkdir -p data` before `docker compose up`, so the directory
  belongs to the deploy user. Docker would create a missing one as root.
- The mount carries `:z`. SELinux is enforcing on cloudlab; `:z` relabels the
  directory `container_file_t` so the container may write to it.

The app runs as root inside the container, so the file on the host is owned by
root. Read it with `sudo cat`.

### Stored briefs

`/api/lead` writes each brief to `data/leads/<id>.json` (`receivedAt` and
`lead`; `LEADS_DIR` overrides the directory) before it answers the visitor, and
deletes the file once the relay accepts the mail (`lib/lead-outbox.ts`). The
directory is in the same bind-mounted, backed-up directory as the list.

A file that stays means the mail has not gone out. The site retries it at every
start, then after 1, 5, 15 and 60 minutes, then hourly, and logs each failure
without the brief. To read one, use `sudo cat`; delete it only after you have
answered it by hand. A file the site cannot parse is logged by name and left.

A brief can arrive twice if the site stops between the relay accepting it and
the file being deleted. The directory holds at most 10 MB (`LEADS_MAX_BYTES`
overrides). At the cap, or when the write fails, the site mails the brief while
the visitor waits, and tells them it did not send if that fails too.

With `NTFY_URL` and `NTFY_TOPIC` set (`NTFY_TOKEN` if the server asks), the site
pushes an alert when briefs are waiting and when one is lost, each at most once
a day. The alert never holds anything the visitor typed.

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
`X-Request-Id` header. Run `docker logs antonshubincom-web 2>&1 | grep <id>` on
cloudlab to find the `[request]` line with the visitor's address and the answer,
and the `[email:smtp]` line of each mail that request sent. That log is deleted
when a deploy replaces the container, and between deploys Docker keeps at most
three files of 10 MB. `/privacy` states this, so change them together.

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
a root shell with `ssh -t cloudlab sudo -i`, then:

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
# Copy next to the list first, then swap it in under the site's own write lock,
# so no sign-up can write an older list over the restored one.
cp "$SRC/subscribers.json" "$DST/subscribers.json.restore"
flock "$DST/subscribers.json.lock" \
  mv "$DST/subscribers.json.restore" "$DST/subscribers.json"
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
rm -rf /tmp/antonshubin-restore
```

The app reads the file on every request, so no restart is needed.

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
deno run --node-modules-dir=none --no-prompt -R -W=. jsr:@spy4x/server@1.157.0/env-age64/cli keygen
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
