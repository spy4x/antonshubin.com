# Images

## OG link-preview images

`scripts/og-images.ts` generates the 1200×630 PNGs committed under
`static/img/og/`: one per blog post (`blog/<slug>.png`), one per project page
(`projects/<slug>.png`), one per tool page (`tools/<slug>.png`) plus the hub
(`tools.png`), one for `/about` (`about.png`), and one landscape default for the
site (`default.png`, `lib/head.ts`'s `DEFAULTS.ogImage`) — replacing the SVG
covers and the old 1200×1800 portrait photo, none of which LinkedIn, X, Facebook
or Slack render as a link preview. It renders each PNG from the post/project
title and description already in `lib/data.ts`, never from the committed cover
SVGs, through the Chromium already pinned for the browser-driven tests
(`test/browser.ts`'s `launchChromium()`) instead of adding a new image-rendering
dependency. Every card embeds the site's own faces from `assets/fonts/`
(Literata 600 for the title, Geist 400 for the subtitle, Latin and Cyrillic), so
a card looks the same on any machine and matches the site.

Regeneration is one command: `deno task og` (no build needed). Run it whenever a
post or project title or description changes, then commit the changed PNGs — for
example after #201 renames the mig post from "200-line" to "lightweight". This
script is dev-machine only: the production Docker build (`denoland/deno:2.9.7`,
no Chromium) never runs it, it only serves the PNGs already committed.
`test/og-images.test.ts` guards that every post and project has its PNG at
exactly 1200×630, reading each file's PNG header directly — deterministic and
offline, no browser needed to run the check itself.

`.ringmaster/generated.json` lists what `deno task og` writes, so a merge can
rebuild those files instead of resolving their conflicts by hand. Update it when
the task starts writing somewhere else or one of its paths moves.

The repository's GitHub social preview, `docs/social-preview.png` (1280×640,
#291), is a separate task because its screenshot comes from the built home page:
`deno task social-preview` builds first, boots the site with `startSite()`,
writes the PNG and strips its metadata. `deno task og` never touches it, so a
stale build cannot rewrite it. GitHub has no API for it: after the file changes,
Anton uploads it in Settings → General → Social preview.

## Project screenshots

No project or tool screenshot WebP (`static/img/projects/`, `static/img/tools/`)
is wider than `MAX_SCREENSHOT_WIDTH` (1600px, `lib/image-path.ts`, #336): the
lightbox decodes every pixel before it paints, so a 2500px shot lagged.
`deno task optimize:screenshots` scales PNG sources and oversized WebP-only
files down to it, and `test/screenshot-width.test.ts` fails on a wider one.

A brief that asks for new screenshots of a project names every screenshot in
that project's folder, not only the ones the issue mentions, so the environment
is built once.

## Pictures in posts

On a 390px phone a post's column is narrower than the screen, so a full-width
screenshot shrinks until its text is unreadable (#585). Ask for a tight crop of
the part that matters, or a second, narrower picture for that part, and check
that its labels are at least 14px tall once scaled to a 390px screen. The post
page gives every WebP, PNG and SVG picture in the body its file's `width` and
`height` (`lib/post-image-sizes.ts`), so the page keeps its space before the
file loads; an SVG's come from its root `width` and `height`, else its
`viewBox`.

## Videos

A tool page's demo clip (#454) is a copy of the one canonical clip in the tool's
own repository, under `media/demo/` beside the recipe that remakes it (#521).
`lib/video-sources.ts` pins each repository to a full commit, and
`deno task pull:videos` copies `demo.webm` (VP9, offered first), `demo.mp4`
(H.264), `poster.webp`, `poster-640.webp` and `captions.vtt` from
raw.githubusercontent.com at that commit into `static/video/tools/<slug>/`,
rewriting only the files that changed. A private repository (Issuemill's
spy4x/issuemill) needs a token, sent only to raw.githubusercontent.com:
`GITHUB_TOKEN=$(gh auth token) deno task pull:videos`. A clip is never recorded
or edited here: change it in its repository, then move the pin and run the task.
Seed's admin panel video (`admin-panel.*`, shown in "See it running") comes from
spy4x/seed's `apps/mpa/` through the same task, and Issuemill's from its
`media/reviewer/`. A clip whose title or end card shows an old name ships as its
poster only (Pursekin's today), without `video`. A clip's length, captions,
music and file size follow the global `demo-video` skill, and it shows staged
demo data only. Nothing downloads before the visitor presses play (`DemoVideo`),
so the size budget protects only the person who pressed. Its `lib/tools.ts`
entry names it in `clip` (title, caption, poster); set `clip.video` (`duration`
as ISO 8601, `uploadDate` the commit day) only once both files are committed,
which also adds the `VideoObject` JSON-LD. `test/tool-frame.test.ts` fails when
an entry marks a clip committed and a file is missing. `/video/*` is cached like
`/img/*` (docs/cache-control.md). `main.ts` answers a `Range` request for
`/video/*` with 206 Partial Content (`lib/video-files.ts`, through `@std/http`'s
`serveFile`), because Safari plays an MP4 only that way and Fresh's static files
ignore `Range`. Strip the poster's metadata like any image.

## Image metadata

Every image committed under `static/` or `assets/` ships without metadata: no
EXIF or XMP in a WebP, no text, time or EXIF chunk in a PNG, no editor stamp in
an SVG (a generator comment, `<desc>Created with …</desc>` or a `<metadata>`
block). The tools that made them left camera and software names, dates, a local
file path and app build ids, which every visitor downloaded (20 KB on the hero
photo alone). Run `deno task strip-metadata` after adding or replacing any
image, or `deno task strip-metadata <file>...` for just those files, and commit
the result. It removes whole metadata chunks only; pixel data and colour
information (ICC profiles, gamma, sRGB) are copied byte for byte, so the image
looks the same. `test/asset-metadata.test.ts` fails on any image that still
carries metadata. `deno task og` and `deno task optimize:screenshots` re-encode
from pixels and add none, so only hand-added files need the step. Fonts keep
their name table: it holds the OFL licence.
