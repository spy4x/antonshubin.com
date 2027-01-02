# AGENTS.md — antonshubin.com

Read `README.md` first. The global agent instructions own Git Flow, review and
cleanup; this file adds what is specific to this repo.

## Anton's goals and this site's role

Every page and every post exists to move Anton's goals forward, so read them
before writing anything for the site. They live in `~/sync/code/ai-memory/`:
`profile.md` ("Goals", "How I sell", "Proof I can show") and `situation.md` (the
current plan, targets and dates). The numbers and the private parts stay there,
never in this public repository.

In short, as of September 2026:

- **Now: paid client work.** Buyers arrive from Upwork, referrals and LinkedIn.
  The site does not bring them; it closes them. A visitor should leave convinced
  that Anton is a senior full-stack engineer and tech lead they can trust with
  their project and budget, and know how to book a call.
- **Next: his own products and the YouTube channel.** The open-source tools on
  `/tools` get one launch at a time; stars, issues and requests decide which
  gets product hours. Videos come from the week's real work.
- **Personal brand** (Anton's request, 26 September 2026): every post should
  build the reputation he sells on, so the posts add up to one recognisable body
  of work instead of scattered pieces.

## Designing a page

Every new page, and every redesign of a page a visitor uses to decide (home,
work, services, booking, tools, writing, how I work), goes through the global
`design` skill before any code: the expert roles in parallel, one merged spec
with wireframes at 390px and 1440px on the issue, then one implementer and the
design gate. #246 and PR #258 are the worked example. A small fix, such as a
bug, a wording change or one element, follows the rule for small changes in the
global `AGENTS.md` section "Design".

What this site adds to that flow:

- The page's issue holds its job (what a visitor must believe and then do), the
  sample URLs to review, and its order against any feature issue on the same
  route. That feature issue keeps its content bullets; its layout bullets are
  input for the design roles, not decisions.
- The designer's brief frames the role as a senior product designer of modern
  developer portfolios and SaaS case-study pages.
- Facts only Anton can supply go into a separate content issue; the page ships
  with today's wording meanwhile.
- Screenshots: `deno task build` in a throwaway worktree, then a throwaway
  script with `test/harness.ts`'s `startSite()` and `test/browser.ts`'s
  `launchChromium()` at 390px and 1440px, closing both in a `finally`. A script
  kept outside the repository runs with `--config deno.json`, or its imports do
  not resolve.
- Reuse `FactCard`, `PromiseTimeline`, `ClosingBand`, `ProjectFactCard`,
  `ImageGallery`, `ProjectReviews`, `StatusMark` and `Button` before drawing.
- Tests guard the H1, the first-screen elements, the JSON-LD, and axe plus no
  horizontal scroll at 390px and 1440px in a browser test.

Every review and spec keeps "Visual system" and "Content rule" (below), with
wording from the `lib/*.ts` data files or facts Anton supplied; home LCP no
worse (`deno task lcp --ab`, plus `--path` for the page itself); a hero image as
the only eager, high-priority image; 0 axe violations and no horizontal scroll;
one real `<h1>`; no `Review` or `AggregateRating` JSON-LD for Anton's own
reviews (Google treats that as self-serving); and the crawler files following
any change to headings or structure.

## Tasks (from `deno.json`)

```bash
deno task check                 # fmt --check + lint + type check + test + test:browser
deno task test                  # build, then test:unit (see docs/testing.md)
deno task test:unit             # deno test without the browser tests; needs a built site
deno task guards                # the fast checks that read the whole site; no build or browser
deno task trunk:check           # install, fmt, lint, types and guards: the check before work lands on `trunk`
deno task test:browser          # every **/*.browser.test.ts (Playwright, scripts/browser-shard.ts); needs a built site and Chromium
deno task dev                   # dev server (Vite, HMR)
deno task build                 # production build (Vite)
deno task start                 # run the production server
deno task update                # update Fresh
deno task deploy                # production → antonshubin.com
deno task env:encrypt           # every .env* → its .env*.age (age64)
deno task env:decrypt           # every .env*.age → its plaintext (age64)
deno task env:status            # key presence + which env/age files exist
deno task publish:blog          # after deploy: live check, Dev.to publish, IndexNow, links, newsletter send
deno task launch-kit            # draft a repo launch's Reddit/HN/LinkedIn/Dev.to/YouTube posts
deno task video-kit             # transcript → titles, description, chapters, blog draft
deno task video-cut             # the video kit's cut step: prepare, then render (docs/video-kit.md)
deno task links                 # print a page's tagged (UTM) URL for every channel
deno task plan-value            # API-list-price value of a weekly agent-plan limit, from local Claude Code, Codex and Antigravity logs
deno task weekly-numbers        # Umami/GitHub/YouTube numbers → markdown + NTFY
deno task umami-reports         # create, update or retire the Umami goals and funnels (--dry-run to preview)
deno task pull:videos           # copy each tool clip from its repository at the pinned commit
deno task pull:tool-fixtures    # copy the upstream files the tool pages quote (READMEs, task file, MCP tools, deno.json imports) at their pinned refs into test/fixtures/
deno task pull:ts-libs-readmes  # copy the ts-libs READMEs at TS_LIBS_TAG into the ts-libs page test's fixture
deno task optimize:screenshots  # compress portfolio screenshots
deno task og [slug...]          # the 1200x630 OG PNGs: the named ones, else only those whose text changed
deno task social-preview        # build, then regenerate docs/social-preview.png (1280x640, GitHub)
deno task lcp                   # home page LCP, CPU + network modes, n=15, behind nginx gzip (needs a build and nginx; --ab for A/B, --path for another page)
deno task lighthouse            # the Lighthouse budget on the pages in scripts/lighthouse/lighthouserc.json, median of three runs, a third only when two disagree (needs a build, nginx and Chromium; CI step lighthouse; paths as arguments measure only those pages)
deno task lighthouse:live       # the live site's Lighthouse, mobile then desktop, ~15-20 min; NTFY push on a miss; deploy starts it detached (docs/deploy.md)
deno task strip-metadata        # strip EXIF/XMP/text chunks from every image under static/ and assets/
```

A red test fails `deno task check` and blocks the merge like a red lint.

After the last merge of `main` and before review, run `deno task guards`: in the
root for a change outside `seed-site/` or to `seed-site/.woodpecker/ci.yml`
(`scripts/ci-workflows.test.ts` reads it), in `seed-site/` for a change under
it, and both for a change to both.

## Environment setup for a new worktree

Run `deno install --frozen` first: until it has filled `node_modules/`,
`deno task build` fails in `vite.config.ts`.

Run `deno task env:decrypt` in each checkout: it turns `.env.prod.age` into
`.env.prod` and `.env.deploy.age` into `.env.deploy` with
`@spy4x/server/env-age64` (per-value age64, no `sops`). The key, `.age/key.txt`,
lives only in the main checkout (Syncthing replicates it; keep an offline copy),
and a linked worktree finds it through its `.git` file, so skip the global
`env-key-copy.ts` step. Never copy an env file or the key between checkouts or
worktrees.

## Deploy

Stop after merging a pull request. Never deploy unreviewed or unmerged code.
Once daily, release only the newest fully verified first-parent commit of
`origin/main` ahead of production. An urgent hotfix can ship sooner only after
its exact merged commit passes the same checks. Follow `docs/deploy.md` for the
release gate, `BUILD_ID`, the Cloudflare purge, the live build-id check, the
rollback and the retired `/sw.js` (kept until about January 2027). `.env.deploy`
is read locally and never uploaded. Keep `compose.yml`'s bind mount of the
host's `data/` and the deploy's `rsync --delete` exclusion of `/data/`, or a
deploy empties the subscriber list and the newsletter's sent log.

## Seed site

`seed-site/` is the rebuild of this site on Seed (#591), growing beside the live
site until it moves to the root at the switch (#802); #790–#801 are the steps in
between. It is a copy of Seed with Seed's own `AGENTS.md` and `CLAUDE.md`, minus
the lines naming `AGENTS.seed.md`. The root `deno.json` excludes it and
`.dockerignore` leaves it out, so the old site's checks and image never see it;
its own checks run from inside `seed-site/`. In CI they run in
`.woodpecker/seed-site.yml` for changes under `seed-site/` or to that workflow
and for the `hourly` cron on `main` regardless of paths. Woodpecker never reads
`seed-site/.woodpecker/`. A pull request confined to `seed-site/` skips the old
site's browser shards, `video-cut` and Lighthouse on GitHub (`docs/testing.md`,
"Continuous integration").

Take Seed's changes as Seed's `docs/products.md` says, with paths under the
folder. From the repository root:

```sh
git fetch https://github.com/spy4x/seed main
git diff --binary "$(cat seed-site/.seed/commit)" FETCH_HEAD -- . ':!AGENTS.md' $(sed '/^$/d; s/^/:!/' seed-site/.seed/skip) | git apply --3way --directory=seed-site && git rev-parse FETCH_HEAD > seed-site/.seed/commit
```

When the sync changes the `install`, `check` or `integration` step, a service or
the `markdown_only` list of `seed-site/.woodpecker/ci.yml`, make the same change
in `.woodpecker/seed-site.yml` in the same pull request, keeping its
`cd seed-site` and `diff.relative` lines (its comments say why).

## Code style

Double quotes, no semicolons, 2-space indent, 80 columns — what `deno fmt`
enforces (`"semiColons": false` in `deno.json`), so run it instead of
hand-formatting. Double quotes override the global "backticks for strings" rule;
backticks only for interpolation.

## Visual system

The detail is in `docs/pages/visual-system.md` and `docs/pages/type.md`.

- `assets/styles.css`'s `@theme` block is the only place a colour is defined,
  and every class uses its tokens: a raw palette colour (`slate-*`) is a bug.
- The accent fill is only on the Book action in the page body:
  `variant="primary"` with `data-primary-book`. No navigation entry is a call to
  action or carries the accent (#529), and the selection tokens never use it.
- `components/Button.tsx` is the one button component; `buttonClass()` gives a
  plain link the same classes. Never add a second class for a property the
  library sets without `!`. Never call `cn()` (tailwind-merge) from code an
  island imports.
- A status is a `StatusMark`: a shape plus a word, never colour alone.
- Use `font-semibold` for anything meant to look bold: the site ships no Geist
  500 file. Fonts are self-hosted under `assets/fonts/`, never `static/fonts/`.
- No `<link rel="preload">` for any font: measured, it made the home page's LCP
  worse.

## One wording per action

Every link or button that books the call says `BOOK_LABEL` ("Book a free
30-minute call") and every one that opens the brief says `BRIEF_LABEL` ("Send a
written brief"), both in `lib/nav.ts` next to `BOOK_HREF` and
`WRITE_FALLBACK_HREF` (#190); inside a sentence they are spliced through
`decapitalize()`. The navigation never says either: it names the booking page
`CONTACT_LABEL` ("Contact", #529), and `NEW_TAB_LABEL` is the scheduler's own
page. Headings and prose that name the call use `INTRO_CALL`.
`test/action-wording.test.ts` scans every sitemap page, `/pay`, a not-found URL
and both llms files, and fails on any other wording; its `EXCEPTIONS` list names
each deliberate one with its reason and fails when one is no longer on its page.

## Blog posts

How a post's text ends is the global `blog-post` skill, section 5 "Voice". On
this site, a post page ends with the author (photo, name, `ROLE`,
`AUTHOR_LINE`), the newsletter ask and the reply-by-email line, never Book or a
priced service link (Anton, 13 November 2026: the reader should finish the post
having enjoyed it, not find it was an ad). The newsletter mail of a post has no
booking P.S. `test/blog.test.ts` checks every post page.

## Content rule

What the site and its posts may claim is the global `owner-voice` skill,
"Marketing", which says when a missing fact may be a flagged guess and what is
never guessed. Stricter here: a number a post presents as measured comes from
that measurement, never from a guess. No sentence on the site says Anton reviews
every change himself: a reviewer agent does, and he reviews the code and the
agents' sessions weekly (`WEEKLY_AUDIT` in `lib/why-not-just-ai.ts`).

## Shared libraries

The audit of what this repo still keeps locally is the table on issue #195 (a
comment starting `<!-- agent -->`). Part 2 of #195 moves the components to
`@spy4x/preact-*`, all ten packages pinned together, exactly (`Button`,
`StatusMark`, the CI pill's badge and `cn` so far). Do not add a second local
copy of a component they hold. `toJsonLd` stays because `jsonLdText` escapes
only `<`.

## Reference docs

Before changing what the right column names, read the doc on its left
(`docs/pages/` holds one doc per page).

| Doc                             | Before changing                                                                     |
| ------------------------------- | ----------------------------------------------------------------------------------- |
| `docs/catalog.md`               | a catalog item, a price or the role label                                           |
| `docs/proof.md`                 | an Upwork figure, a promise, a testimonial or a margin note                         |
| `docs/tools-registry.md`        | `/tools` or `lib/tools.ts`                                                          |
| `docs/testing.md`               | CI, a test, or how LCP is measured                                                  |
| `docs/analytics.md`             | analytics events                                                                    |
| `docs/csp.md`                   | the Content-Security-Policy                                                         |
| `docs/newsletter.md`            | the mailing list, the forms that post to the site or outgoing mail                  |
| `docs/publishing.md`            | (before publishing) a blog post                                                     |
| `docs/utm.md`                   | (before making) a tagged (UTM) link                                                 |
| `docs/seo-ai-crawlers.md`       | routes, content or positioning                                                      |
| `docs/cache-control.md`         | cache headers                                                                       |
| `docs/images.md`                | OG images, screenshots or any committed image                                       |
| `docs/redirects.md`             | redirects, or retiring a URL                                                        |
| `docs/pages/navigation.md`      | the rail, the tab bar, the More sheet, the phone header or `lib/nav.ts`             |
| `docs/pages/site-frame.md`      | the layout, footer, profiles, core pages, breadcrumb, not-found, privacy, skip link |
| `docs/pages/visual-system.md`   | a colour token, `Button`, the library's tokens or classes, or `StatusMark`          |
| `docs/pages/type.md`            | fonts or type                                                                       |
| `docs/pages/home.md`            | the home page, `FactCard`, `PromiseTimeline` or `ClosingBand`                       |
| `docs/pages/work.md`            | `/work` or a `/work/<slug>` project page                                            |
| `docs/pages/about.md`           | `/about`                                                                            |
| `docs/pages/infrastructure.md`  | `/infrastructure` or `lib/infrastructure.ts`                                        |
| `docs/pages/services.md`        | `/catalog` or a service page                                                        |
| `docs/pages/booking.md`         | `/book`, the calendar embed or the brief form                                       |
| `docs/pages/how-i-work.md`      | `/how-i-work` or `lib/faqs.ts`                                                      |
| `docs/pages/why-not-just-ai.md` | `/why-not-just-ai`                                                                  |
| `docs/pages/tools.md`           | a `/tools/<slug>` page or the tool frame                                            |
