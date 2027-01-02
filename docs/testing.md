# Testing and CI

## Continuous integration

GitHub Actions runs `.github/workflows/browser.yml` on each push to a pull
request into main, including `[WIP]`. Title and body edits start no run.
Woodpecker runs `build` on ready pull requests. Neither deploys. The
[release gate](deploy.md#release-gate) requires full verification before a daily
release or hotfix.

GitHub always builds and runs `unit`. In parallel, `changes` verifies the
Gitleaks download and scans the commits reachable from the merge commit but not
its first parent, including changes later removed. It uses built-in rules,
redacts findings and suppresses scanner output. A failure blocks the PR. Run
`python3 -B scripts/pr_checks_test.py` with Python 3.11+, Git and Gitleaks
8.30.1 to test the gate locally.

- Quick checks cover additions and edits to the README, docs, blog content and
  images, selected pages, tools and unit tests. The allowlist lives in
  `scripts/pr_checks.py`. Seed-only additions and edits also skip the slow root
  jobs. Seed checks still run in Woodpecker as described below.
- Full checks add four browser shards, `video-cut` and Lighthouse. They run for
  migrations, payments, sign-in and other sensitive root paths, unknown paths,
  mixed Seed and root changes, deletions, renames and empty or malformed change
  lists. A pull request from a `snapshot/` branch always runs them, because it
  carries an hour of work from `trunk` that no pull request tested. A failed Git
  comparison blocks the PR.

The required `browser` job always checks that `changes` and `unit` passed. All
three slow jobs must pass for full checks or all skip for quick checks. To
verify a ready PR, run `gh pr checks NUMBER --required` and confirm both
`browser` and `ci/woodpecker/pr/woodpecker` are green on its current head. Check
the GitHub run for the expected skips. To restore all root tests on every PR,
replace the final `print` in `scripts/pr_checks.py` with `print("mode=full")`,
keep the scan and push a new commit to open PRs after merging the change. No
protection change is needed.

A commit pushed while the title starts with `[WIP]` runs no Woodpecker workflow
for the site, so it lacks `ci/woodpecker/pr/woodpecker`, which branch protection
requires, and cannot merge. Removing `[WIP]` from the title starts the workflow
without a push. Putting `[WIP]` back without a push keeps the earlier status, so
it does not block a merge. The top of each file explains the conditions;
`scripts/ci-workflows.test.ts` checks them.

- `build` (`denoland/deno:2.9.7`, Woodpecker): `deno install --frozen` (retried
  twice, because a dropped npm download fails it) and `deno task build`, with
  `DENO_DIR` in `.ci/deno-dir`, and a copy of the deno binary in `.ci/bin/`. The
  workspace carries both, `node_modules` and `_fresh/` to every later Woodpecker
  step, so nothing after it installs or builds again.
- `unit` (same image, on GitHub, on a push to main and in the nightly run): fmt,
  lint, type check and `deno task test:unit`, minus `scripts/video-cut.test.ts`,
  test files side by side (`--parallel`): as many as the CPUs on GitHub, two on
  Woodpecker's shared host (`DENO_JOBS=2`).
- `browser-1` to `browser-4` (`mcr.microsoft.com/playwright:v1.63.0-noble`, on
  GitHub and in the nightly run): `scripts/browser-shard.ts` splits every
  `**/*.browser.test.ts` into four shards of about equal CI time, by the seconds
  in its `SECONDS` table, and `scripts/browser-shard.test.ts` fails unless the
  shards cover every file exactly once. The image holds the Chromium build that
  Playwright version launches, with its libraries and fonts, so no step
  downloads a browser. Its tag must match `deno.json`'s `"playwright"` pin
  exactly.
- `video-cut` (`jrottenberg/ffmpeg:7.1-ubuntu2404`, on GitHub and in the nightly
  run): the one test that needs ffmpeg, ffprobe, libass and a font.
- `lighthouse` (the Playwright image, on GitHub and in the nightly run): the
  Lighthouse budget on the built site. In the nightly run it starts after `unit`
  and the browser shards, since a busy CPU lowers the performance score; split
  into shards side by side, pages fell below 95. It installs nginx.
  `scripts/lighthouse/runner.ts` runs Lighthouse under Deno in the image's
  Chromium, launched once, and stops a page after two runs when they settle
  every category's median of three (`scripts/lighthouse/verdict.ts`). A page
  below budget is measured once more, fresh, after the full pass, and fails the
  step only if it fails again: under a loaded CI host a page nobody touched can
  drop just under 95. The site and nginx run on free ports, so two runs on one
  machine do not collide. A much busier host can fail both passes. When every
  failed page missed only performance, with a score in every run and at most one
  failing run on a quiet CPU (`benchmarkIndex` 2000 or more), `run.sh` builds
  the merge base with the target branch and compares the two servers' answers
  for every path those pages loaded (`scripts/lighthouse/compare.ts`). It then
  times five full responses per server and path (a path whose status differs is
  not timed), one at a time, alternating which server goes first. A page passes
  when the status, headers and bytes are the same (CSP nonce aside) and no
  path's median is more than 100 ms above the base's: nothing measured here
  points at the change. The log says which pages were relaxed. A page whose
  bytes differ is measured with Lighthouse on both builds in turn, in one
  Chrome, both behind gzip (`scripts/lighthouse/turns.ts`): five runs per build,
  alternating which goes first. It passes when its median performance is at most
  3 points below the base's, and the log shows both lists of scores. Everything
  else stays red: a path over 100 ms slower, its bytes the same or not, a failed
  request, a lower median, a run with no performance score (a page new in the
  change is a 404 on the base), runs that fail or take over 20 minutes in all,
  and any change under `scripts/lighthouse/` or `.github/workflows/`, or to
  `.woodpecker/woodpecker.yml`, which can lower a score with the same bytes. Not
  seen: a slowdown of 3 points or less per change on a page whose bytes differ,
  and on a page with the same bytes a slowdown under 100 ms per response or one
  that shows only under parallel requests. On `main`, as in the nightly and
  hourly runs, the base is instead the commit production runs
  (`scripts/lighthouse/live-base.ts`), so those limits count per deploy, and
  `lighthouse:live` checks the budget on the live site after each one. The run
  stays red when that commit cannot be read or is not behind HEAD, or when the
  check's own files changed since it. Lighthouse's simulated throttling barely
  counts one slow server response, which is why the responses are timed apart.
  `lighthouse:live` never relaxes anything.

  Lighthouse's npm packages come from the committed
  `scripts/lighthouse/deno.lock`, frozen, so a package that differs from the
  lock is refused when Deno downloads it (one already in the Deno cache is not
  checked again). The command that regenerates the lock is beside the pins in
  [chrome.ts](../scripts/lighthouse/chrome.ts).

To measure a few pages, build, then name their paths:
`deno task lighthouse /tools/seed /about`. Each path must be one of
`scripts/lighthouse/lighthouserc.json`'s pages; no paths measures them all.

The CI check is mobile only, and it cannot judge the audits that depend on
production headers, such as `is-crawlable` and `http-status-code`: a local
server sends none of the live site's headers. `deno task lighthouse:live` covers
both gaps after a deploy: the live site, mobile and desktop (docs/deploy.md,
"Live Lighthouse after a deploy").

When a browser test gets much slower or faster, update its line in
`scripts/browser-shard.ts`'s `SECONDS` so the shards stay even.

A push to main runs `build` and `unit` for the root site. Hourly runs cover the
tests that quick pull requests skipped. A failure opens an issue without
blocking unrelated merges.

The nightly run is a Woodpecker cron named `nightly` on branch `main`, schedule
`0 2 * * *` (02:00 UTC), created once in the repository's settings, **Crons**,
as in Seed. It runs every Woodpecker step above, the browser shards and
`video-cut` included; when one fails, `notify-nightly` pushes the pipeline's
link to NTFY with the `ntfy_url`, `ntfy_topic` and `ntfy_token` secrets, which
must be allowed on the `cron` event. A red nightly run blocks nothing.

Woodpecker also accepts a cron named `hourly` on `main` only. It runs the same
build and tests as `nightly` without sending notifications. It also runs all
three Seed steps and both services below, even with no changed paths or only
documentation changes. The workstation timer below starts it.

A separate `weekly-numbers` step runs only on the Sunday `weekly-numbers` cron
and only runs `deno task weekly-numbers`. When it fails, `notify-weekly-numbers`
pushes the pipeline's link to NTFY. No build or tests run on that trigger. See
`docs/weekly-numbers.md` for the env vars it needs and the one-time Woodpecker
cron setup.

On pushes and pull requests, a change under `seed-site/` or to
`.woodpecker/seed-site.yml` runs that workflow apart from the steps above:
Seed's own `install`, `check` and `integration` steps, with Postgres and Valkey,
inside that folder ("Seed site" in [AGENTS.md](../AGENTS.md)). As in Seed, a
change of only the Markdown Seed's `markdown_only` list names (its docs and
READMEs, not its blog posts) skips `integration` and both services. It reports
`ci/woodpecker/pr/seed-site`, which branch protection does not require, since a
pull request that changes only the old site never gets it. GitHub still runs
`unit`, whose tests read `seed-site/.woodpecker/ci.yml`.

### Hourly checks on changed main

Use one trusted workstation with Bash, jq, flock, GNU coreutils, GitHub CLI
signed in as the owner with issue write access, and the Woodpecker API helper
with permission to run crons. In Woodpecker's **Crons**, check for `hourly`. If
absent, create it once. Keep it **disabled** so only the timer dispatches it.

```sh
~/sync/code/dotfiles/tools/woodpecker-api.sh repos/3/cron -X POST --json \
  '{"name":"hourly","branch":"main","schedule":"0 * * * *","enabled":false}'
```

Verify the name, branch and disabled switch. From reviewed main, install the
files outside the checkout. Repeat after updates.

```sh
install -Dm700 scripts/hourly-main.sh ~/.local/lib/anton-hourly.sh
install -Dm644 -t ~/.config/systemd/user scripts/anton-hourly.service scripts/anton-hourly.timer
systemctl --user daemon-reload
systemctl --user enable --now anton-hourly.timer
systemctl --user list-timers anton-hourly.timer
```

Each tick claims the latest main SHA once under a lock and polls outstanding
runs, including older commits. Inspect the journal and the atomic snapshot.

```sh
journalctl --user -u anton-hourly.service
jq '.main as $sha | {$sha,run:.runs[$sha]}' ~/.local/state/anton-hourly/runs.json
bash scripts/hourly-main.test.sh
```

Only `pass` confirms both workflows and every required step on that SHA in one
hourly pipeline. Compare the candidate SHA with live main and the linked
pipeline before relying on the record. The timer never deploys. `pending` and
read `error` retry on the next tick. A `failed` run or `unknown` dispatch opens
or updates one p1-critical issue. A passing main closes it. An interrupted POST
may have started a run. Check Woodpecker for that SHA before any manual retry.
The timer never repeats that POST.

An empty answer, such as when GitHub's hourly request limit is used up, exits 4.
systemd then runs the check again every 15 minutes, and marks the service failed
after about two hours of it.

From a checkout with a freshly fetched `origin/main`, run
`bash ~/.local/lib/anton-hourly.sh --latest` to find the first saved pass
walking main's first parents from newest to oldest. Use `--verify FULL_SHA` to
check one commit on that same path, including an older rollback target. Both
modes read the saved pipeline again from Woodpecker and print only the full SHA
on success. Missing or inconsistent proof fails with empty stdout, without
trying an older pass. Neither mode fetches, locks, writes state, dispatches a
run or reports an issue.

To disable, run `systemctl --user disable --now anton-hourly.timer` and let any
active service finish. To roll back, remove the three installed files, run
`systemctl --user daemon-reload`, remove only the disabled `hourly` cron in
Woodpecker and revert the scheduler change. Keep the snapshot to prevent
duplicate dispatch on reinstall. Nightly and weekly schedules stay in place.

## Rendered-page tests

Some fixes only exist in rendered HTML, not source, so a test must fetch a built
page and look. `test/harness.ts` exports `startSite()`: boots the production
server on a free port and returns `{ get, html, stop }` — `get` uses
`redirect: "manual"` so a 301 is visible as one, `html` throws unless status
200, `stop` is safe to call twice. `test/html.ts` provides `visibleText()`,
`jsonLd()` and `count()` for asserting on structure and short phrases, never
prose — the copy changes often, and a test that pins a paragraph breaks for the
wrong reason. `test/structure.test.ts` guards site structure (catalog, nav,
redirects, prices, labels). `test/head-lengths.test.ts` (#494, #669) fails when
any sitemap page's `<title>`, a blog post's too, is over 60 characters before "
— Anton Shubin" or its meta description over 155. `test/label-in-name.test.ts`
(#236) fails when an `aria-label`led button or link's visible text is not part
of its name, on every sitemap page plus `/pay`, and pins that each `/pay` copy
button names its field. `test/a11y.test.ts` (#160) guards nav `aria-current` and
icon-only accessible names, from server-rendered HTML only — it doesn't cover
the two lightboxes' buttons, which only exist after client JS opens them (see
"Browser-driven tests"). The library `Rail` sets `aria-current` on its entries
from the path `components/Nav.tsx` hands it: "page" on the page, "true" on its
section, so a nested route passes its own path. Contact is the page on `/book`
only, also when it links `/book#brief`, which is matched by its `contact` key.
An entry that is not current carries `aria-current="false"`, so Fresh's renderer
leaves the rail's links to `/` (the portrait and the More sheet's Home row)
alone; Fresh would otherwise mark every link to `/` as the current section on
every page. The phone header's two links are never current and carry a fixed
`aria-current="false"` for the same reason, as do the footer's links and the
page's links to `/` or to its own section (#692). `test/a11y.test.ts` checks all
three home links. `test/nav.test.ts` checks Contact on every page (the rail's
bottom slot, the More sheet and the phone header), one current mark per screen
size on every page, no current mark in the page or the footer, the tab bar's
order, the More sheet's links and the portrait's top slot. `test/html.ts` slices
the rail's parts (`railColumn`, `railTop`, `tabBar`, `moreSheet`) and the page
(`pageBody` stops at the footer, `mainContent` at the phone dock), because the
footer follows `<main>` in the same column and the dock follows both.
`lib/markdown.test.ts` (#160) tests `lib/markdown.ts` directly, no server
needed. `test/bot-filter.test.ts` (#179) boots the site with placeholder
`UMAMI_URL`/`UMAMI_ID` and checks that known crawlers get no Umami script or
preconnect links while browsers do. `routes/_app.tsx` makes that decision at
render time with `lib/bots.ts`'s `isBot()`; nothing rewrites HTML after it is
rendered.

`deno task test` is `deno task build && deno task test:unit` — the site builds
once per `deno task check` run, before any test starts. `startSite()` never
builds itself; it throws a clear error naming the missing file and task if
`_fresh/server.js` doesn't exist, so running `deno test` directly without a
prior build fails loudly instead of skipping silently. `deno task test`'s
permissions are narrow (`--allow-net=127.0.0.1,0.0.0.0`, `--allow-run=deno`) and
apply to every file it runs, so the unit tier runs offline.
`test/tools/ts-libs.test.ts` proves the page still quotes the ts-libs README and
TypeScript examples from package READMEs and module docs. The offline copies in
`test/fixtures/ts-libs/` keep the root README without the integrations provider
list and the example blocks as text at the tag in `TAG.txt`. The test fails when
that tag differs from `TS_LIBS_TAG`, and `deno task pull:ts-libs-readmes`
refreshes the copies. The other tool pages' quotes (mig's README and
`deno.json`, caldav-tasks-web's task file, caldav-mcp's tool files, Seed's
`deno.jsonc` and README) are checked the same way against
`test/fixtures/<repo>/<ref>/<path>.txt`, listed in `scripts/tool-fixtures.ts`
with the ref in the path, so a version bump without
`deno task pull:tool-fixtures` fails on a missing file; Seed's and mig's `main`
commits are bumped by hand. A pull deletes the copies its list no longer names
(`scripts/pull-fixtures.ts`). Any test that looks network-shaped stubs
`globalThis.fetch` itself. The browser-driven tests below need `-A`, so
`test:unit` ignores every `*.browser.test.ts` and they run separately, via
`deno task test:browser` (`scripts/browser-shard.ts 1/1`: all of them in one
process), which doesn't build either — it relies on running after
`deno task test` inside `check`, and fails loudly (not silently) on its own
before a build.

`startSite()` starts the server with the permissions of the `start` task in
`deno.json`, which the live site runs, plus read and write on the OS temp
directory. So a feature that needs a new permission fails in CI.

**How to add a rendered-page guard.** Call `startSite()`, fetch with
`site.html()` or `site.get()`, assert with `count()`/`visibleText()`/`jsonLd()`,
then `await site.stop()` in a `finally`. Consume or cancel every response body
(`res.body?.cancel()`) so tests keep passing Deno's resource sanitizers.

**The `guards` task.** `deno task guards` runs the fast checks that read the
whole site, with no build or browser. Whole-site tests that need a build
(`startSite()`) stay in `test:unit` only. Add a new whole-site test that needs
no build to the `guards` list in `deno.json`.

**The `trunk:check` task.** `deno task trunk:check` installs the locked
dependencies, then runs the format, lint and type checks and `guards`. It is the
quick check for work that lands on `trunk` without a pull request, so it must
pass in a clean checkout and stay near a minute.

## Browser-driven tests

Some behaviour only exists after client JS runs — hydration, focus, a
`<dialog>`. `test/browser.ts`'s `launchChromium()` launches Chromium for every
file below and fails loudly, naming the install command, if none is found.
Playwright's version must match exactly across `deno.json`'s import map, the
Playwright image tag in `.woodpecker/woodpecker.yml` and
`.github/workflows/browser.yml`, and `test/browser.ts`'s `PLAYWRIGHT_VERSION` —
on a mismatch the image holds a different Chromium build than the one launched.
Every one calls `startSite()` and run under `deno task test:browser` with `-A`,
not the narrow `deno task test`.

Two rules keep them stable on a busy machine (#219). Open a page with
`test/browser.ts`'s `newPage(browser, options)`, never `browser.newPage()`: it
blocks service workers. The site's old worker used to reload the first page,
which landed mid-test and failed the next `page.evaluate` with "Execution
context was destroyed"; the site registers none any more (#285), and blocking
keeps any future one out of tests that are not about it. Only
`test/sw-retired.browser.test.ts`, which is about the worker, opens a context
without it. And when a click or a submit navigates, wait for that navigation
itself (`Promise.all([page.waitForNavigation(), click])` or `page.waitForURL`)
instead of a bare `waitForLoadState` after it, which can resolve on the old
page. Never retry a test on this error.

Playwright's `:visible` checks only the element it is attached to, so
`section:visible .c` still matches a `.c` that is `display:none`. Put it on the
last compound of the selector (`section .c:visible`) or use
`.filter({ visible: true })`; both treat `opacity: 0` as visible.

- `test/lead-form.browser.test.ts` (#157): submits the lead form (stubbing
  `/api/lead`), asserts focus lands on the success heading without scrolling the
  page, and that the form/success panels swap `inert`. The success heading needs
  `focus({ preventScroll: true })`; the test only reproduces the scroll jump
  with the submit button pinned to the bottom of the viewport. Since #272 it
  also checks that a brief sent from `/book?service=<slug>` posts the slug and
  its success panel points up to `#book` instead of a second calendar, and that
  the home page mounts the calendar only after a submit. Since #1049 it checks
  that a refused brief shows every field's error and focuses the first, that
  each control's focus ring is whole at 360 px (`ringSides()` in
  `test/browser.ts`), and that the panel fits its `max-height` on phones with
  every error shown. It checks the wait shown for a 429 and that a brief posts
  how long the page was open (`_elapsed`), including time before hydration. The
  lost-response test routes the browser request through the POST handler and
  counts saves and fake relay deliveries across a retry and a fresh form.
- The lead and newsletter form browser tests hold back scripts while a visitor
  types (#1101). Enter and a click must leave the page alone. Once scripts run,
  the fields and the posted values must match what the visitor typed.
- `test/lead-stored.test.ts`: on the built site, against a relay that never
  answers, a brief is on disk after the answer and mailed again by a restarted
  site with no request.
- `test/a11y.browser.test.ts` (#165): the project and blog lightboxes' dialog
  naming, button names and focus-return to the trigger; the nav (#185): the
  phone More sheet's Escape handling (closes it, returns focus to More, and does
  nothing when already closed), the desktop rail's top-to-bottom Tab order with
  no rotated ancestor, horizontal labels and an icon on every stop, the absence
  of any Links control in the rail and the More sheet, More filled on Home,
  About and Infrastructure, and the 390px tab bar (Work, Services, Search,
  Writing and More, no Book, the current page and section filled, More filled on
  a page listed under it, its sheet marking that page, and a backdrop tap
  closing the sheet and returning focus to More), and the site footer as the
  page's one `contentinfo` landmark, outside `<main>`, on /, /about and /blog.
  The explicit `triggerRef.current?.focus()` calls in both lightboxes are kept
  on purpose, even though native `<dialog>` already restores focus. Since #246
  it also checks the project gallery's "n / N" counter and its named
  Previous/Next buttons, and runs every axe-core WCAG 2 A/AA rule plus a
  horizontal-scroll check on six sample project pages, and on `/tools` and every
  tool page, at 390 and 1440px. At 390px those tool pages also get axe's
  `target-size` rule (#452), walked half a screen at a time with the sticky tab
  bar hidden, and every visible copy button must be at least 44px tall. `/pay`
  gets the same axe, scroll and copy-button height checks.
- `test/contrast.browser.test.ts` (#160): axe-core's `color-contrast` rule
  (version pinned exactly in `deno.json`, like `playwright`) against six
  representative pages, served with a placeholder `SCHEDULE_URL` because the
  booking buttons only render when it is set (#175), plus synthetic probes for
  pairings axe can't reach on its own — an `aria-hidden` separator, a lone
  symbol character, a gradient background. Colour tokens live in
  `assets/styles.css`'s `@theme` block. See the test file's own header for which
  of the fix's colour changes each page or probe covers, and the two it doesn't.
  Every axe run that checks contrast calls `settleTransitions()`
  (`test/browser.ts`) first: in a section `content-visibility: auto` skips, a
  colour transition can stay at its start, and axe would read that colour
  (#1083).
- `test/csp.browser.test.ts` (#177): the Content-Security-Policy (see
  [csp.md](csp.md)) actually holds in a real browser — `securitypolicyviolation`
  events, not just the header's text — across every static page and one
  representative page per dynamic route, the `/book` booking calendar's runtime
  `<iframe>`, and a full unsubscribe link (GET the confirm page, POST the form).
  Two negative controls prove the listener and the policy do something: an
  inline `<script>` with no `nonce` is blocked and reported, and an iframe to a
  disallowed origin is reported. Served with placeholder
  `SCHEDULE_URL`/`UMAMI_URL`/`UMAMI_ID` (RFC 2606 hosts) so the policy has to
  cover both — a request failing (no such host) is fine, a CSP violation isn't.
  See the test file's own header for why it samples pages instead of crawling
  the whole sitemap.
- `test/sw-retired.browser.test.ts` (#285, #259): with service workers allowed,
  a first visit to `/book` loads once, requests no other page, never asks for
  `/sw.js`, registers no worker and keeps a value set on `window`; and `/sw.js`
  registered by hand deletes a cache the old worker left and unregisters itself.
  `test/sw-retired.test.ts` pins the script's text and that no server-rendered
  page mentions `serviceWorker`.
- `test/visual-system.browser.test.ts` (#184): no heading, nav item or button
  renders in a monospace font; the accent colour is painted as a background only
  by the primary button and the Book action (scans computed `background-color`
  on representative pages against a live-resolved `bg-accent` probe, so a token
  edit can't desync the check from `assets/styles.css`); Literata and Geist show
  up in `document.fonts` and every font request is same-origin, with no CSP
  violation. Since #365 it also scans every sitemap page plus `/pay`, a
  not-found URL, `/unsubscribe` and `/subscribe/confirm` at 1440px for the
  accent (and its hover shade) as text, border, outline, underline, ring or SVG
  fill or stroke outside `[data-primary-book]`, checks sample links, form
  fields, a secondary button, a rail entry, the rail's portrait and a More sheet
  row (opened directly, since More is phone-only) while hovered and focused, and
  fails on a source class in `routes/`, `components/` or `islands/` that uses an
  accent token for anything but a background. Its style sheet scan also covers
  the extra pages' inline sheets, an accent literal inside a custom property and
  a variable an element's ancestor sets to the accent (#830). Since
  preact-components#571 it also checks that the project gallery's Previous/Next
  (`navigationVariant="ghost"`) are transparent inside a Rule strong border and
  fill on hover, and that their row stays 40px tall with and without them.
  `test/no-emoji.test.ts` (not browser-driven — a plain `startSite()` +
  `visibleText()` check, like `test/rendered.test.ts`) walks every page in
  `/sitemap.xml` plus `/pay` for `\p{Extended_Pictographic}` characters,
  excluding `©`/`®`/`™`, plain digits and `<pre>` code samples, which quote
  files as they are.
- `test/notes.browser.test.ts` (#186): the margin note next to a project page's
  outcome line (`/work/foodrazor`) sits beside its claim with no horizontal
  scroll at 1100, 1280 and 1440px (the page's `scrollWidth` stays within the
  viewport and the `.note-aside` element's right edge stays inside it) and below
  it at 390px; the home page's Upwork note sits stacked under its figures in the
  fact card at every width (#269) — the CSS breakpoint in `assets/styles.css`'s
  `.note-wrap`/`.note-aside` rules, not checkable from server-rendered HTML
  alone since it depends on computed layout.
- `test/meet-embed.browser.test.ts` (mig#44): `islands/MeetEmbed.tsx`'s
  `message` listener actually resizes the booking iframe to the height a
  `mig:height` message reports, and keeps applying later messages, not just the
  first one — against a tiny stub `/embed` server this test starts itself
  (`SCHEDULE_URL` pointed at it), not a real mig instance. A second case proves
  the "same origin, wrong window" guard: a same-origin sibling iframe posting a
  spoofed `mig:height` message never resizes the booking iframe, because
  `event.source` isn't that iframe's own `contentWindow`. Since #272 it also
  proves the placeholder: the frame shows on the first valid message (the
  listener exists before the island inserts the frame), a frame allowed by
  `frame-ancestors` shows despite `X-Frame-Options: DENY` (what mig's `/embed`
  sends today), a refused frame ends in the failure message after
  `EMBED_TIMEOUT_MS`, a late height shows the calendar as soon as neither
  fallback link has focus, and without JavaScript the box shows the new-tab
  link. A page opened hidden is not called failed, and the wait starts over each
  time it is shown (#1190).
- `test/blog-overflow.browser.test.ts` (#222, #274): at 390px, no blog post in
  the sitemap is wider than the screen, and no "Read next" row
  (`[data-read-next] li` in `routes/blog/[slug].tsx`) ends past its right edge;
  the old Previous/Next cards were clipped by an ancestor, so only each row's
  own box shows such an overflow. It also runs every axe-core WCAG 2 A/AA rule
  plus a horizontal-scroll check on `/blog` and three sample posts at 390 and
  1440px. At both widths, the tables of the Deno migration and Seed posts fit
  the column without sideways scroll, and no code name without a space or hyphen
  in a cell splits across lines (#609). On the Opus post, the short value "Sep
  20–21" stays on one line at both widths: `lib/markdown.ts` marks body cells of
  `SHORT_CELL` characters or fewer `nowrap`. At 390 and 1440px no post's code
  block (`.blog-content pre`) is wider than its box (#596: code wraps rather
  than scrolls), a long unbroken token written into a block at 390px breaks
  inside it, and on the Woodpecker post each wrapped code line continues 2ch
  past its own indent, never at column 0. It checks that the post image
  lightbox, on a phone turned sideways, keeps its close button clear of a 47px
  safe-area inset, closes on a tap beside the image and returns focus to the
  image button. Since #867 it also checks that at 390px a post picture larger
  than the lightbox's fitted box offers "Actual size" (a button or a tap on the
  picture shows it at its natural width, scrolling both ways, with Close and the
  toggle kept in view; the arrow keys scroll it; every opening starts fitted),
  that zoomed at scroll 0 the picture starts inside the screen and below both
  equal-height buttons with its caption hidden, that after keyboard zoom the
  scroller's Parchment and Ink focus ring still shows on all four edges once
  panned (read from the drawn pixels), and Shift+Tab reaches Close, then the
  toggle, that a tap on the picture un-zooms and moves focus to the toggle, that
  a picture which fits (no click zoom, no zoom cursor), has not loaded, failed,
  or was closed before it loaded and then replaced by a fitting one, offers
  none, and that the zoomed dialog has no axe violation, best-practice rules
  included. It blocks service workers, like every test that opens pages through
  `newPage()`.
- `test/post-components.browser.test.ts` (#537): a post's interactive components
  render disabled with the post's own numbers, then hydrate and follow the
  keyboard (the runs calculator on the Trail-code post, the cached share slider
  on the Opus post, the checklist on the cost laboratory post); the first input
  sends one `post-try` with no entered value; and every component box passes
  axe-core's WCAG 2 A/AA rules (through `@axe-core/playwright`) with no
  horizontal scroll at 390 and 1440px.
- `test/safe-area.browser.test.ts`: at 390px the phone tab bar clears an
  iPhone's home indicator. iOS Safari reports a zero
  `env(safe-area-inset-bottom)` unless `routes/_app.tsx`'s viewport meta tag
  carries `viewport-fit=cover`, but Chromium applies an emulated inset either
  way, so the test checks the tag's content and, separately, that the tab bar's
  padding follows a 34px inset set through CDP's
  `Emulation.setSafeAreaInsetsOverride`.
- `test/frame.browser.test.ts` (#293): the skip link is hidden until focused and
  then visible; `/`, a project page, `/privacy` and a not-found blog URL have no
  axe violations and no sideways scroll at 390 and 1440px, each with one footer;
  and at 390px the footer's last line clears the tab bar. A Book button held at
  a transition's start must pass axe, and a wrong colour on it must still fail.
- `test/card-links.browser.test.ts` (#336): a click on an empty corner of a
  `/work` archive row, a `/tools` card or a `/catalog` card opens its page (the
  card's one link is stretched over it with `after:absolute after:inset-0`, as
  on the highlight cards), and a link inside a catalog card keeps its own
  target.
- `test/services.browser.test.ts` (#547): a service page's price card hides its
  Promises row at 390px only where the page opens with "What you can count on",
  the `/catalog` checklists of a row start at the same height at 1440px, and
  each compact promise link is named by its promise title alone.
- `test/book-contact.browser.test.ts` (#445): from 320 to 1440px, the `/book`
  contact card keeps the email address on one line inside its column, with no
  sideways scroll.
- Tool page layout (#675), measured as box edges:
  `test/tool-frame.browser.test.ts` (every product page's top line is one line
  at 1440px, 12px above the `<h1>`, clear of the hero media),
  `test/tools/zond.browser.test.ts` (at 390px no curl line breaks inside a word,
  and the diagram is the one-column version with labels at least 12px tall),
  `test/tools/caldav-tasks-web.browser.test.ts` (the task file follows the chips
  at 390px with the note after it; both "What was tested" tables put the status
  at one x), `test/tools/ts-libs.browser.test.ts` ("Run the example" wraps
  inside its box with the copied text unchanged; the package focus ring stays
  clear of the name) and `test/tools/dotfiles.browser.test.ts` (the workflow
  fits at 360px and the team link works without scripts by keyboard and mouse).
- `test/analytics.browser.test.ts` (#318): `post-read` counts once, only when
  the end of a post has been on screen and 15 s have passed (Playwright's fake
  clock), and the not-found page counts `not-found`. It, `lead-form` (brief
  events) and `meet-embed` (calendar and booking events) replace Umami with
  `test/browser.ts`'s `recordUmami()` and read the calls with `trackedCalls()`.

## Measuring LCP

`deno task lcp` (`scripts/lcp.ts`, not part of `deno task check` — it needs a
production build and several seconds per sample) measures the home page's
Largest Contentful Paint (or the page `--path /work/smartlite` names), mobile
viewport (390×844), in two modes: `cpu` (4x CPU throttling only) and `network`
(CDP `Network.emulateNetworkConditions`, 150ms latency, 200 KB/s down/up,
service worker blocked so every sample is a genuine first load) — both by
default, since a regression can show up in only one of them. Reports every
sample plus the median, min and max. Each build is loaded through nginx with
gzip, with the Lighthouse check's `scripts/lighthouse/nginx.conf`, because
production serves pages compressed: measured uncompressed, a page that grew by
14.5 KB of HTML and CSS showed a 132 ms network gap that was 12 ms behind gzip.
So it needs `nginx`, like `deno task lighthouse`.

`--ab <dirA> <dirB>` compares two already-built site directories (each needs its
own `deno task build` first) instead of only the current worktree — alternating
samples between them with a _fresh_ Chromium instance and a fresh server process
per sample, not two long-lived servers measured back-to-back, so a slow run
doesn't make whichever build was measured second look artificially better or
worse (confirmed necessary: measuring the same commit twice in separate batches
gave different medians before this mode existed). This is the reliable way to
compare a branch against `origin/main`: clone or `git worktree add` a copy of
`main`, build it, then `deno task lcp --ab <main copy> <this worktree> --n 15`,
adding `--path <page>` for a page other than `/`.
