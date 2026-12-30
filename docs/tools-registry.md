# Tools registry

`lib/tools.ts` is the only list of my own projects (#189, #273): `/tools`,
`/tools/<slug>`, the sitemap and both llms files read it, and adding a tool is
adding an entry there. Every field except the name, the job line, the summary,
the status and the kind is optional, and the page shows only the blocks an entry
has data for: no registry means no install line, no `ci` means no CI pill, no
`repo` means no repository row. A project with no page yet would be a `toolRows`
entry, not in the sitemap or the llms files; there is none today. The hub cannot
show one: `components/tools/hub/hub.ts` names tools only (`tool()` throws on any
other slug), and `test/tools/hub.test.ts` fails while a row exists, so such a
project gets a `tools` entry before it reaches the hub. A status is written down
for every entry, never guessed from its link: `in-use`, `ready`, `beta`, `wip`,
`paused` or `archived`, and "Live" is only ever a link to a running public
instance. A tool's `registry.published` decides whether its pinned install
command is offered with a copy button or marked "Not yet available"; flip it to
`true` the day that version is really on its registry.

Numbers that change on their own — stars, licence GitHub detected, last push,
and the latest finished push pipeline's status on the default branch in
Woodpecker (the newest one when none has finished) — live in
`lib/github-snapshot.json`, written by `deno run -A scripts/github-snapshot.ts`
(read through `lib/github-snapshot.ts`) and committed: the file is what a page
renders from when the hourly refresh (below) is off, has not finished yet or has
never succeeded. It sits in `lib/`, not `data/`: the deploy's rsync excludes
`/data/` and `compose.yml` bind-mounts the host's `data/` over it, so nothing
committed under `data/` reaches production. Rerun the script and commit the JSON
when a CI status matters; `test/tools.test.ts` checks each page shows what the
snapshot holds. Each tool page's 1200×630 preview comes from `deno task og`,
like a post's.

**Hourly refresh (#273).** On the server, `lib/tools-live.ts` refreshes each
tool's latest version (JSR, npm or Docker Hub, from `registry.latestFrom`),
stars and CI status, in memory, through the same calls the script makes
(`lib/snapshot-fetch.ts`). Each call keeps its own last good answer and the time
it was fetched: a good one is asked again after an hour, a failed one after five
minutes, and only the calls that are due are made. A failed call keeps the last
good answer (the committed value until the first success) and never throws, a
pipeline list with no push run keeps the CI status already shown, every call
times out after 5 seconds, and a page never waits for a refresh: a request gets
the last answer (or the committed file) at once and the refresh runs in the
background. It runs only when `TOOLS_LIVE_REFRESH=1` (set in `compose.yml`), so
`deno task test` and a dev server never call out; tests build a refresher with a
stub `fetch` (`lib/tools-live.test.ts`). A tool page says when its CI status was
fetched or that it is the committed file, and the hub's "Versions" line gives
the oldest version fetch and, when some were never fetched, how many were
(`checkedLabel()`). Nothing is kept across a restart. `/tools` and `/tools/*`
are cached for an hour so a refresh reaches visitors (`lib/cache-control.ts`).

rostok skips version refresh so its binary installer in the hero and the Deno
alternative in the band and on the hub match the catalog. When updating its
version and command, run `deno run -A scripts/rostok-catalog.ts` and commit both
the catalog and the stack list fixture.

preact-components has no `latestFrom`: its version and install command are the
`@spy4x/preact-ui` pin in `deno.json` (`importedVersion()`), the release the
site runs and its palette demo indexes. A tool's `posts` link each post to its
page (the post header shows "The tool:
<name>", then its `live` link and its repository); its `catalogSlug` picks the
catalog item the band's "Have me build it" column names; `deployable` adds
`SoftwareApplication` JSON-LD, whose `url` is only ever its running `live`
instance, with its `website` in `sameAs`. A tool page's links send `outbound`
(`to` `live` or `github`, `item` the slug), `cta` and `book` with `item`, and
its copy button `tool-install-copy`; see "Analytics in the code" in
[analytics.md](analytics.md).

**The tool frame (#454).** Every tool page wears one shared frame from
`components/tool-frame/`, so a visitor who has read one page can read the next;
the spec is issue #454. A custom page is `routes/tools/<slug>.tsx`, which Fresh
matches before `routes/tools/[slug].tsx`; `[slug].tsx` stays for every tool
without one and draws a default middle from the entry ("What you get" cards,
credit, live proof, "What it is", the screenshots the hero does not show, "How
it fits", "Where it stands"). A custom page loads its data and renders the frame
with its own middle as children:

```tsx
export default define.page(async function OkoPage(ctx) {
  // components/tool-frame/tool-page.ts; null only for a slug not in the registry
  const data = await loadToolPage("oko")
  if (!data) return <NotFound pathname={ctx.url.pathname} />
  return (
    <ToolFrame data={data} currentPath={ctx.url.pathname}>
      {/* the page's own middle */}
    </ToolFrame>
  )
})
```

A `workflow` entry keeps its post associations for links from the posts. Its
frame shows the Tools link and status above the page’s own content, without
product details, media, a booking band or More tools. Other tools can still
recommend it. Its hub card links the page through its name alone.

For products, `ToolFrame` renders, in order: the head and JSON-LD (`ToolJsonLd`:
`SoftwareSourceCode`, `SoftwareApplication` for a `deployable` tool, and a
`VideoObject` once `clip.video` is set), the "‹ Tools" back link, `ToolHero`
(the top line `name · job · StatusMark` above a `headline`, and only the
`StatusMark` when the `<h1>` is "name: job", so neither is said twice; beside
media it spans both columns from 1024px, so a long job stays on one line; the
`<h1>`; the lede, which `toolLede()` takes from `lede`, `usedFor`, `standing` or
the summary's first sentences, and which "What it is" never repeats; at most one
secondary button for `live`, an optional `demo` link, "View on GitHub", the hero
media and an optional line under the actions, which `lineFirst` puts above the
media on a phone), the page's middle, `ToolDetails` ("Where it stands" from
`works`/`notYet`, plus the optional `knownIssue`, or the page's `beside`, the
sticky "Tool facts" card `ToolFacts` (with a "Built on" row linking the
starter's page when the entry sets `builtOn`), "Use it if", "Skip it if" and
"Posts about it"), `ToolBand` ("Two ways to use it": the install or quick-start
command and "View on GitHub" beside the catalog price and the page body's only
Book). With `live` and `selfHost`, the band links the paid cloud and free
hosting guide first. The frame ends with `ToolMore` (three tools: the tool's
entry in `MORE_TOOLS` in `components/tool-frame/ToolMore.tsx`, hand-picked by
what a visitor of that tool wants next, unless the page passes its own `more`).
A custom page that keeps the default middle renders `DefaultMiddle`
(`components/tool-frame/DefaultMiddle.tsx`) as its children. Props `hero`,
`beside` and `band` change only what those parts document. `knownIssue`
(`{ text, link }`) is one line under "Works today": the library's `known-issue`
`StatusMark`, a sentence built only from the facts of the open issue it links
to, and that link, which sends `outbound` with `to: issues` and `place: body`.
Set it only while that issue is open (caldav-tasks-web, #119). The hero's header
carries `data-tool-job-hidden` when a page passes `showJob: false` and
`data-tool-own-media` when it passes its own `media`; `assertToolFrame()` reads
both, so a custom page's test passes no options. The hero media is
`ToolHeroMedia`: the `clip` (`islands/ToolHeroClip.tsx`, the library's
`DemoVideo`, sending `demo-play`) in `MediaFrame`, a bordered figure with the
caption under it and no drawn browser window or address bar (#539), or its
poster as a still until the files exist, else the `hero` shot or the first
screenshot; that still is the page's only eager, `fetchpriority="high"` image.
The hero and the middle sit in the frame's one `data-lightbox` box, because the
library's `ZoomableImages` wires only the first such box on a page: the frame's
one `islands/ToolZoom.tsx` makes every image in it that is not inside a link a
keyboard-reachable button that opens full size (sending `zoom`), with a
Parchment focus ring drawn inside the image so its window does not clip it; a
crop opens the full file named in its `data-lightbox-src`. A middle adds no
`data-lightbox` of its own. The middle uses only `@theme` tokens and
`@spy4x/preact-*` components, and never the accent: Book in the band is the only
accent in the page body.

Wording the frame keeps: "Skip it if", never "Don't use it if"; "View on GitHub"
and "open issues" are the only names of links to the tool's repository; Seed is
a "SaaS starter". Every copy button is named by what it copies, so a screen
reader tells them apart: "Copy the install command for <tool or package>"
(`COPY_INSTALL_TITLE` in `components/InstallLine.tsx` plus the name), "Copy the
quick-start command", or the file or block (`Copy compose.yml`, "Copy the embed
code"); two buttons share a name only when they copy the same text. It sits
inside the bordered box with its code, beside it or in the box's header row,
never above the box. For 3 seconds after a copy it reads "Copied", or "Copy
failed" in Brick, which includes a code element that is missing or empty; a
screen reader hears the same words from a status region, and the button keeps
its name. `test/tools.test.ts` pins the names on each custom page and
`test/tool-frame.browser.test.ts` the placement. `test/tool-frame.ts` and
`test/tool-frame-browser.ts` hold the shared checks a custom page's test calls:
`assertToolFrame()` on the built HTML, `toolPageProblems()` in a browser (axe,
no sideways scroll, one `<h1>` at 390 and 1440px). `test/tool-frame.test.ts`
runs `assertToolFrame()` on every tool page except workflows.
`test/a11y.browser.test.ts` runs axe on every tool page, including workflows.

"What you get" (`features`, drawn by `components/ToolShowcase.tsx`) is one
library `FeatureCard` per entry in a six-column grid: `size` makes a card a
third (default), a half or two thirds wide, so pair cards to fill each row;
cards in a row stretch to one height with the `shot` at the bottom, and
`phoneShot` replaces it under 640px where the full crop would be too small to
read. Crop shots to render near their natural size. `DefaultMiddle` reads, in
page order and each only when set: `features`; `credit` (its `text` and
`links`); "What it is", only without `features`, from the `summary` sentences
the lede has not used and from `packages`; "Live proof" from `proofLinks`, the
links that prove `usedFor`; the `screenshots` the hero does not already show;
the links to other repos in `fits`; and "Where it stands" from `standing`, shown
there only when `usedFor` is also set (without `usedFor`, `toolLede()` falls
back to `standing` and the lede says it). A clip's files follow docs/images.md
"Videos", and a page's own events go in its subsection of docs/analytics.md
"Tool pages". Every claim in these fields comes from the project's own README or
docs, and "Where it stands" only from its status section. Screenshots live in
`static/img/tools/<slug>/` (see [images.md](images.md)). A starter's catalog
item (`kind: "starter"`) says "Built on" and links the starter's page.

**The hub (#456).** `/tools` (`routes/tools/index.tsx`) is arranged by hand, not
in registry order: `components/tools/hub/hub.ts` names the spotlight (the tool
being launched, Seed today) and the slugs of each section in page order
(Products I build and run, Running right now, In the terminal, Under the hood,
Being built), then the archive, and `HubTools.tsx` draws them, each entry read
through `withLiveVersion()`. `test/tools/hub.test.ts` fails when a tool is in
none of them, so a new tool, or one that changes status, is placed there by an
edit. The spotlight shows the tool's headline as an `<h2>`, its lede and its
clip, whose poster is the page's one eager image. A card in one of the first
three sections (`components/tools/hub/HubParts.tsx`) shows the tool's clip,
looping once pressed, else its poster, `hero` shot or first screenshot at 16:10,
so a tool gets its picture on the hub the day its entry gets one; then its name
(linking its page), `StatusMark`, `job`, the first sentence of `usedFor`, and
one action: `live`, else the install line with Copy, else "View on GitHub". An
"Under the hood" card is the same without the picture; a "Being built" or
archive line shows `standing` or the `job`. The hub shows no CI pill and no
licence: those are on each tool's page. It carries `CollectionPage` and
`ItemList` JSON-LD in page order, and no `VideoObject`.

The hub is kept light for its first paint: a card's picture is the narrowest
file its `srcset` names (`smallestFile()`, about 640px; give a new screenshot a
copy about 720px wide), loaded lazily without a `srcset`, so a 3x phone does not
fetch the 1280px copies; a screenshot only shows, with no lightbox; and its
response carries no `modulepreload` `Link` header (`lib/late-scripts.ts`), so
the clip and Copy scripts load after the HTML instead of beside the stylesheet.
