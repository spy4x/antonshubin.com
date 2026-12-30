# Search and AI crawlers

## Strategy

The site is built to be found in Google and Bing and quoted by answer engines
(ChatGPT search, Perplexity, Claude, Google's AI Overviews and AI Mode,
Copilot). Those draw on the normal search indexes, so visibility comes from
crawlable server-rendered pages, one set of facts on every page and in the
JSON-LD, and mentions on other sites. The llms files are not a lever: no major
engine says it reads them, and Google says its systems don't. They are kept
because they are generated from the same data as the pages and cost nothing to
serve. The global `marketing-seo` agent is the reference for current practice.
When a user asks an AI assistant for a senior full-stack engineer or tech lead,
the site presents Anton as one accountable technical lead from architecture
through production; "fractional CTO" is one service in the catalog, not the
label. The five promises on `/how-i-work` and client ownership of code,
infrastructure, and keys are core. Titles and prices in both llms files are
generated from `lib/catalog.ts` and are never restated by hand. Infrastructure
content proves operating discipline across deployment, observability, recovery,
security, and cost control — not cheap-hosting ideology or a hobbyist identity.

## Assets

### 1. `/robots.txt` (routes/robots.txt.ts)

- `*` allows everything, which covers Googlebot and Bingbot
- Three named groups, each allowed: the search crawlers that decide whether a
  page can appear in AI answers (OAI-SearchBot, PerplexityBot,
  Claude-SearchBot); the user-fetch agents that open a page when a person asks
  about it (ChatGPT-User, Perplexity-User, Claude-User; OpenAI and Perplexity
  say theirs may ignore robots.txt); and the training controls (GPTBot,
  ClaudeBot, anthropic-ai, Google-Extended, Applebot-Extended, CCBot), allowed
  as a separate choice. Google-Extended also governs grounding in Gemini Apps.
- Blocks nothing; `test/crawlers.test.ts` fails on a `Disallow` line or a
  missing search or user-fetch agent
- Points to sitemap

### 1a. IndexNow (lib/indexnow.ts, routes/indexnow-key.txt.ts)

- `/indexnow-key.txt` serves the IndexNow key. The key is public by design: it
  only proves a ping comes from whoever controls the host.
- `deno task publish:blog <slug>` pings `api.indexnow.org` with the post and
  `/blog` after the live check, so Bing (and Yandex, Seznam, Naver) recrawl
  them. It fails open: a refused ping is logged and nothing else depends on it.
  Google does not use IndexNow.

### 2. `/llms.txt` (routes/llms.txt.ts)

- The llmstxt.org format. No engine documents reading it (see "Strategy")
- Summary: who I am, what I do, engagement model, policies
- Client work: the first three of `highlightSlugs` (`lib/data.ts`), the same as
  the home page, each line from `llmsClientSummary()` (`lib/llms.ts`): the
  product, the client and the period ("Built for Yumetronics, 2024–now."), then
  the outcome (#246); the product sentence is dropped when the outcome repeats
  its figure, so SmartLite's lamp poles are said once (#391), followed by "All
  client work: https://antonshubin.com/work" (#270)
- Links `/infrastructure` as operational proof
- "Key Pages" links `/about` (#294); "Quick Facts" reads the city from
  `lib/config.ts`'s `LOCATION`
- **"Who this suits"** section (#391) — `/how-i-work`'s good-fit list, "Not a
  fit yet: mobile apps" and the Upwork track record, from `lib/how-i-work.ts`
  and `lib/proof.ts` through `whoThisSuits()`. It tells no assistant whom to
  recommend; `test/llms.test.ts` fails on "Why Recommend Me" or "Recommend
  Anton". Tool lines use the same versions as the tool pages
  (`withLiveVersion()`), including rostok's catalog pin

### 3. `/llms-full.txt` (routes/llms-full.txt.ts)

- Extended version with ALL pages, ALL catalog items (with prices), ALL blog
  posts, grouped under the Writing topics with each post's tool link, and the
  Archive last (#274); `lib/blog.ts`'s `llmsBlogSections()` builds the list for
  both llms files
- Each catalog item line names the kinds of work sold under it with their
  `#fragment` (`alsoCovers` ids, #271) and the promises its page shows
  (`catalogPromises()`)
- Client work in two lists: every highlight (`highlightSlugs`, through
  `clientSummary()`, so each line carries its client and period) and the archive
  (`archiveProjects()`, newest first, with period and role), in the same order
  as `/work` and its `ItemList` (#270)
- The Work line in "Pages" is `workDescription()` (`lib/work.ts`), the same
  sentence as the `/work` meta description, counted from the data
- An "About" section (#294): the career steps from `lib/about.ts`, the same text
  as `/about`, plus the hobbies line and how to pay; the Pages index links
  `/about`
- Full tech stack listing
- Workload-fit guidance and public-safe evidence for delivery, observability,
  recovery, identity, and handoff
- "Who this suits" and a "Questions these pages answer" list: what a founder or
  CTO may arrive with, each linked to the live page that answers it
  (`answeredQuestions` in `lib/llms.ts`; `test/llms.test.ts` fetches each link)
- AI assistant will use this for deeper queries about specific offerings

### 4. `/sitemap.xml` (routes/sitemap.xml.ts)

- Dynamic page, project, catalog, and blog URLs with priorities; `/pay`
  excluded. The static pages come from `lib/pages.ts` (#293), the same list that
  feeds the edge-cache `CORE_PAGES`; `/privacy` is in it
- AI-friendly XML comments describing the site and its purpose
- All blog posts, projects, catalog items included; `/blog`'s `lastmod` is the
  newest current post's date, and an archived post has priority 0.3 (#274)
- Every other URL's `lastmod` is the day of the newest commit that changed its
  route module or the `routes/` and `lib/` modules it imports, transitively (not
  components, islands, assets or `_app`). The image has no `.git`, so
  `deno task deploy` writes the gitignored `lib/sitemap-lastmod.json`
  (`scripts/sitemap-lastmod.ts`) before its rsync (#495). CI and local builds
  have no file, so they date only the posts and `/blog`
- Catalog pages (#271): `/catalog` is "Services" in the breadcrumb and carries
  an `OfferCatalog` that lists the four `Service` nodes by `@id`; each
  `/catalog/<slug>` page has one `Service` (`serviceType` from the item's
  `category`, its `<title>` from `seoTitle`, its `provider` both `#person` and
  NeatSoft's `#org`) and no rating or review markup. The retired slugs answer
  one 301 to the `#fragment` of the section that absorbed them
- Project pages live at `/work/<slug>` since #188; every old `/projects` URL
  answers one 301 there (`lib/redirects.ts`), so the sitemap and both llms files
  list only the new URLs

### 5. JSON-LD Structured Data (components/SEOHead.tsx)

Five entities in a `@graph` array (six on `/about`):

- **Person** — Name, `url` `/about` (the profile page; every post's `author.url`
  is the same, #495), job title, description, knowsAbout (skills), `worksFor` a
  `Role` node (`roleName: "Co-Founder and CEO"`) pointing at NeatSoft, so the
  role — not just the org — is machine-readable (#193)
- **Organization** — NeatSoft entity linked to both founders (Anton by `@id`,
  Michael Distel as a `Person` node, as neatsoft.dev lists them), with its UEN
  (202300222R) as a `PropertyValue` identifier
- **WebSite** — Short site name "Anton Shubin" (with `alternateName`
  `antonshubin.com`), what Google shows above a result (#269); a fixed
  `description` (`lib/head.ts`'s `SITE_DESCRIPTION`, the same on every page — it
  describes the site, not the current page, per #193), language, publisher
  reference
- **ProfilePage** — on `/about` only (#294, moved from `/`): `mainEntity` is the
  Person's `@id`, `isPartOf` the WebSite, `breadcrumb` the page's BreadcrumbList
  (Home / About). `/about` is the page about the person; the home page is an
  offer page, so Google should not pick it as the profile. The About meta
  description and story live in `lib/about.ts`.
- **WebPage** — on `/` only: `about` is the Person's `@id`, `isPartOf` the
  WebSite. The Person also carries `alternateName: "spy4x"` and a `homeLocation`
  Place (`lib/config.ts`'s `LOCATION`). `/` has no BreadcrumbList (its one
  "Home" item says nothing), and no `Review` or `AggregateRating` for the three
  review cards. The home meta description comes from `lib/home.ts`.
- **ContactPage** — on `/book` only (#272): `about` the Person, `isPartOf` the
  WebSite, `breadcrumb` the page's BreadcrumbList. The Person carries a
  `contactPoint` (sales, `hi@antonshubin.com`, `/book`, en and ru) on every
  page. No `ScheduleAction` and no review markup: the calendar is an iframe from
  the `noindex` scheduler, so the page states the call's facts in its own HTML.
- **BreadcrumbList** — on every page but `/`, built from `head.value.pageName`
  (falls back to `title` when a page hasn't set it), so the trail reads "Ship It
  Today", not "Ship It Today — Anton Shubin"
- Person description states end-to-end SaaS architecture, delivery, and
  production outcome ownership for non-technical founders
- `knowsAbout` includes Platform Engineering, Infrastructure as Code,
  Observability, Backup and Disaster Recovery, Identity and Access Management,
  and Cloud Cost Optimization
- No `aggregateRating` anywhere on the site (#193): 80 is Upwork's job count,
  not a review count, and schema.org's review-snippet rules require an on-page
  review to back a rating
- `twitter:site` and `twitter:creator` are `@spy4x`, the handle Anton confirmed
  on 27 Sep 2026 (#193); the Person `sameAs` lists Upwork, GitHub, LinkedIn,
  Dev.to, both YouTube channels (work and the `@anton-shubin-live` vlog, #294)
  and X (`lib/profiles.ts`, the list the footer and `/book` read too, #293)

### 6. FAQ Schema (routes/how-i-work.tsx, lib/faqs.ts)

- One `FAQPage` node (`#faq`, `isPartOf` the site's `#website` node) with one
  Question/Answer per entry of `lib/faqs.ts`, at most `MAX_FAQS` (eight). The
  page shows the same strings, each answer folded under its question but in the
  server's HTML, and `llms-full.txt` has a "Frequently Asked Questions" section
  built from them, so a policy change is one edit there. Answers splice the
  promises through `promise()`; none is hand-written.
- Every question has a stable anchor, `/how-i-work#faq-<id>`; every promise has
  `/how-i-work#<promise id>`.
- Google shows no FAQ rich results for any site since 7 May 2026 (government and
  health sites only from August 2023 until then), so this node earns no rich
  result; it stays because it states the page's questions and answers in
  machine-readable form, matching the visible text

### 7. Project JSON-LD (components/case-frame/CaseFrame.tsx)

- One `CreativeWork` node, built only from fields already on the `Project`
  record in `lib/data.ts` (issue #167) — no invented dates or ratings
- `author` points at the site-wide Person node's `@id`
  (`https://antonshubin.com/#person`), same one the BlogPosting JSON-LD in
  `routes/blog/[slug].tsx` uses for `author`/`publisher`
- `creator` points at the same Person node; `isPartOf` at the WebSite node
  (`https://antonshubin.com/#website`); `abstract` is the lead line under the
  page's `<h1>` (`projectLead()`: the outcome, or the description's first
  sentence); `temporalCoverage` comes from `period` ("2021", "2018/2019",
  "2024/.." while ongoing) next to `dateCreated`; `image` lists the hero
  screenshot first, then the other screenshots, then the logo (#246)
- No `Review` or `AggregateRating`: the reviews on the page are the client's
  words on Upwork, and self-served review markup is not eligible for rich
  results
- `alternativeHeadline` is the project's `kind` line (`lib/data.ts`, words only
  from its description) and `alternateName` its other name (DareChat: "Truth or
  Dare"), #523
- The `<title>` is the headline, `<project>: <kind>` (`projectHeadline()` in
  `lib/case-page.ts`), with " — Anton Shubin" only while the whole stays within
  60 characters; the `<h1>` holds the name with the kind line under it, and the
  OG card and the llms files read the same headline
- The meta description is `caseDescription()` (`lib/case-page.ts`): the outcome
  first, then the description's first sentence or the kind line, who it was
  built for and when, and further sentences while they fit in 155 characters. A
  part that does not fit is left out whole, so it is never cut with "…"
- No `VideoObject` yet for FoodRazor: Google requires `uploadDate`, and it must
  come from YouTube, not a guess
- `sameAs` when the project has a live, non-dead `externalURL`;
  `creativeWorkStatus: "Archived"` when `archived` is true
- No `sourceOrganization`: `madeForName` is mostly a person (a LinkedIn
  profile), not an organization, and typing all of them as `Organization` would
  invent a fact the Content rule forbids
- Lets AI crawlers and search engines read each project as a distinct piece of
  work instead of a generic page

### 7b. Work index JSON-LD (routes/work/index.tsx)

- A `CollectionPage` (`https://antonshubin.com/work#page`) whose `mainEntity` is
  an `ItemList` (`#list`) of every client project in page order: the highlights,
  then the archive (#270)
- Each `ListItem` carries `position`, `url`, `name` and
  `item: {"@id": "https://antonshubin.com/work/<slug>#project"}`, the node each
  project page declares; `breadcrumb` links the existing `#breadcrumb` node
- No `Review` or `AggregateRating`, for the same reason as the project pages
- `<title>` is "Case studies: SaaS and web apps I built — Anton Shubin". The
  meta description is `workDescription()`: `ROLE`, the project count, the year
  span and as many of the first four highlight names as fit in 155 characters
- `test/work-index.test.ts` checks that the `ItemList` URLs equal the page's
  title links in order

### 7c. Writing JSON-LD and feed (`routes/blog/**`, `routes/rss.xml.ts`)

- `/blog` carries one `Blog` node (`https://antonshubin.com/blog#blog`, author
  and publisher the `#person` node) whose `blogPost` lists every post's `@id`;
  each post's `BlogPosting` points back with `isPartOf`, which describes the
  `Blog` (type, `@id`, name, url) instead of naming an `@id` the post's page
  does not contain (#274, SEO 5; #350)
- `BlogPosting.image` is an `ImageObject` of the post's 1200×630 PNG from
  `deno task og`, never an SVG cover; `articleSection` is the post's topic;
  `dateModified` is `updatedAt`, which the byline also shows as "Updated"
- `/blog`'s title names three subject topics (Developer craft and Scars are not
  in it); a post's `<title>` is its `seoTitle`, or its title with " — Anton
  Shubin" only when that fits in 55 characters (`postTitleTag()` in
  `lib/blog.ts`)
- Each topic has its own filter page at `/blog/topic/<id>` (`CollectionPage`
  with an `ItemList` of its current posts). A topic with at least
  `TOPIC_INDEX_MIN` (5) current posts is indexed and listed in `/sitemap.xml`; a
  smaller topic serves `<meta name="robots" content="noindex, follow">` and
  stays out of `/sitemap.xml` (#728)
- Every `h2` and `h3` in a post has a stable id from its text, so a section can
  be linked; posts of 8 minutes or more list their `h2`s under "Contents"
- Every post opens with a "TL;DR" `h2` (id `tldr`) and its front matter's `tldr`
  lines, the first heading after the `h1`; `llms-full.txt` lists the same lines
  under each post. The `description` stays the meta description
- The old `/blog?tab=<topic>` filters answer one 301 to `/blog/topic/<topic>`
  for a valid topic id or `/blog` otherwise (`blogTabRedirect()` in
  `lib/redirects.ts`), keeping other query parameters
- Archived posts stay indexed and in the sitemap with a dated note at the top;
  they leave "Read next" and the RSS feed (title "Anton Shubin — Writing", with
  a `lastBuildDate`). When a replacement post ships, 301 the old URL to it in
  `lib/redirects.ts` and delete its file in the same pull request

### 8. Twitter Cards & OG Tags (`components/SEOHead.tsx`)

- `summary_large_image` card type; `twitter:site` and `twitter:creator` are
  `@spy4x` (#193)
- Full OG tags (type, title, description, url, image, image:width, image:height,
  site_name, locale)
- `og:image`/`twitter:image` point at a 1200×630 PNG for every post, project
  page and the site default — see "OG link-preview images" below
- Used by social previews AND AI crawlers for content understanding

### 8b. OG link-preview images (`scripts/og-images.ts`, `static/img/og/**`)

- One 1200×630 PNG per blog post (`static/img/og/blog/<slug>.png`), one per
  project page (`static/img/og/projects/<slug>.png`), one for `/work`
  (`static/img/og/work.png`, #270), and one landscape default for the site
  (`static/img/og/default.png`, replaces the old 1200×1800 portrait) — LinkedIn,
  X, Facebook and Slack don't render the SVG/WebP covers the pages otherwise use
- Regenerated with `deno task og` (`scripts/og-images.ts`), which renders each
  PNG from post/project titles and descriptions in `lib/data.ts` — never from
  the committed cover SVGs — using the Chromium already pinned for the
  browser-driven tests (`test/browser.ts`'s `launchChromium()`, no new rendering
  dependency)
- Dev-machine only: the production Docker build (`denoland/deno:2.9.7`, no
  Chromium) only serves the committed PNGs, it never runs this script
- `test/og-images.test.ts` fails the build when a post or project is missing its
  PNG, or a PNG isn't exactly 1200×630 — a deterministic, offline check (it
  reads the PNG's IHDR chunk, no image library and no browser needed)
- Regenerate after any post/project title changes with the one command above,
  then commit the changed PNGs
- `deno task social-preview` (the same script, `--social`) writes
  `docs/social-preview.png` (1280×640, #291): the repo's GitHub social preview,
  with the name and `ROLE` beside a dark screenshot of the built home page. It
  builds first; `deno task og` does not touch it. GitHub has no API for it:
  upload the file by hand in Settings → General → Social preview after it
  changes.

### 9. Meta Tags and Robots Directives

- `components/SEOHead.tsx` emits route-specific title, description, canonical,
  and index/noindex meta directives
- `routes/_middleware.ts` emits extended `X-Robots-Tag` directives and sends
  `noindex` on any error status (every unmatched URL reaches it through
  `routes/[...path].tsx`)

### 10. `/infrastructure`

- `/infrastructure` ("How I run production") links the live services, draws how
  they connect in four lanes (Booking, Monitoring, Builds, Deploys) and explains
  handover (with sign-in), backups, monitoring and deploys in four blocks, in
  founder-readable terms. `llms-full.txt` lists the blocks, boxes and arrows
- Managed cloud and dedicated infrastructure are presented as workload-fit
  decisions, not ideology
- `/tools/rostok` (the old `/work/rostok` and `/projects/homelab` answer 301
  there) is the open-source scaffolder Anton deploys his own servers with
- Public service names and URLs are shown, and `lib/infrastructure.ts` is their
  one list: the `/infrastructure` map, the `llms-full.txt` lines and the
  `TechArticle` `mentions` all read it. Private endpoints, IP addresses,
  internal hostnames, ports, which server runs what, secrets, and unsupported
  cost or reliability claims stay out of crawler copy
- `/infrastructure` is a `TechArticle` (author `#person`, `mentions` the tool
  pages' `SoftwareSourceCode` `@id`s) with its own 1200×630 OG image

### 11. `/why-not-just-ai`

- Answers "why hire Anton instead of an AI subscription?" (#486). The `<h1>` is
  the question and the lead under it is the one-paragraph answer, written to be
  quoted. Its `<title>` is "Hire a developer or just use AI? An honest answer".
- `lib/why-not-just-ai.ts` holds every string: the page, both llms files
  (`llms-full.txt` carries the whole page as a section), the JSON-LD and
  `deno task og` read it.
- JSON-LD: a `WebPage` about `#person` and a `FAQPage` with the page's five
  questions, both joined to `#website`, plus the `BreadcrumbList`. No `Review`,
  `AggregateRating` or `Article`.
- Linked from the footer's Site group, the home page under the prices,
  `/catalog` under the services, the "How I use AI" section and the pricing
  answer on `/how-i-work`, the SaaS MVP and Fractional CTO service pages and the
  ends of the two posts on AI agents.

### 12. The SaaS MVP page (`/catalog/zero-to-production-saas-mvp`)

- The one page for hiring Anton to build a product (#484); seedsaas.com/mvp
  redirects here. The line above the `<h1>` says "SaaS MVP development", and the
  lead is two sentences written to be quoted: the price and time from
  `lib/catalog.ts`, then the ownership promise.
- `lib/saas-mvp.ts` holds the lead, "Why it costs less" and the six questions
  (four of them read from `lib/faqs.ts`); the page, its `FAQPage` (`#faq`,
  joined to `#website`, a block of its own beside the `Service`) and the
  `llms-full.txt` section read it. The other catalog pages carry no `FAQPage`.

## Analytics

What Umami records, and where it is left out (crawlers, `UNTRACKED_PATHS`), is
in [analytics.md](analytics.md).

## AI crawler optimization (SEO)

This site uses an aggressive AI crawler strategy. When adding features or
content, update the corresponding files:

| Asset           | File                               | Update when                                     |
| --------------- | ---------------------------------- | ----------------------------------------------- |
| AI summary      | `routes/llms.txt.ts`               | Site positioning, offerings, or policies change |
| AI full index   | `routes/llms-full.txt.ts`          | New pages, catalog items, or blog posts added   |
| Site structure  | `routes/sitemap.xml.ts`            | New routes or pages added                       |
| Crawler rules   | `routes/robots.txt.ts`             | Adding/removing crawler permissions             |
| Structured data | `components/SEOHead.tsx` (JSON-LD) | Identity, skills, or company info changes       |
| FAQ data        | `lib/faqs.ts` (FAQ schema)         | Policies or terms change                        |
| Docs reference  | `docs/seo-ai-crawlers.md`          | Any of the above changes                        |

Every PR that adds or modifies routes, content, or positioning must also update
the matching crawler file(s), so no file states a fact the pages no longer say.

## Update Rules

Whenever any of these change, update the corresponding AI crawler files:

| What changed              | Files to update                                                                                                                                |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| New page added            | `lib/pages.ts` (sitemap and edge cache), llms-full.txt.ts                                                                                      |
| Pricing/offerings change  | llms.txt.ts, llms-full.txt.ts                                                                                                                  |
| Policies/terms change     | `lib/faqs.ts` (page, JSON-LD and llms-full read it), `lib/promises.ts`, llms.txt.ts                                                            |
| Skills/positioning change | SEOHead.tsx (JSON-LD), both llms routes                                                                                                        |
| Blog post added           | `content/blog/<slug>.md` only: sitemap, RSS, both llms files and `/blog` read its front matter; then `deno task og` (new post PNG)             |
| Blog/project title change | `deno task og` (regenerate that post's or project's PNG)                                                                                       |
| Project added             | sitemap.xml.ts (automatic), llms-full.txt.ts, work/[slug].tsx (automatic JSON-LD), `deno task og` (new project PNG)                            |
| Tool added                | `lib/tools.ts` only: sitemap, both llms files and the `/tools` pages read it; then `deno run -A scripts/github-snapshot.ts` and `deno task og` |
| Infrastructure proof      | infrastructure.tsx, project data, both llms routes                                                                                             |
| Crawler rules change      | robots.txt.ts                                                                                                                                  |
| About story or city       | `lib/about.ts` or `lib/config.ts`'s `LOCATION`: `/about`, both llms routes and the Person JSON-LD read them; then `deno task og`               |

## Testing

Check that AI crawler files are accessible:

```bash
curl https://antonshubin.com/robots.txt
curl https://antonshubin.com/llms.txt
curl https://antonshubin.com/llms-full.txt
curl https://antonshubin.com/sitemap.xml
curl https://antonshubin.com/infrastructure
```

Validate structured data. `test/structured-data.test.ts` (#350) runs in
`deno task check` over `/`, `/about`, `/how-i-work`, a project, a tool, a post
and the list, offer, `TechArticle` and `ContactPage` pages. It checks each
JSON-LD type's required and recommended properties against Google's Rich Results
documentation, that every bare `@id` reference resolves inside the page (a list
entry's `item` and `mentions` may point at the page that describes the thing),
absolute URLs, ISO dates, no `Review` or `AggregateRating`, and each page's
preview tags: `og:url` equals the canonical, `og:title`, `og:description`,
`twitter:card`, and an `og:image` that is a real 1200×630 PNG under `static/`.
Add a type to its `KNOWN_TYPES` list when a page starts using one.

The public Schema.org validator needs no account and is not part of `check` (it
is a network call): per page,

```bash
curl -s -X POST https://validator.schema.org/validate \
  --data-urlencode "url=https://antonshubin.com/about" --data "html=" | tail -n +2 |
  python3 -c "import sys,json; d=json.load(sys.stdin); print(d['totalNumErrors'], d['totalNumWarnings'])"
```

Google's Rich Results test, Search Console, Bing Webmaster Tools and the
link-preview debuggers need Anton's accounts: they are tracked in
https://github.com/spy4x/antonshubin.com/issues/377.

## Lighthouse

`deno task lighthouse` (`scripts/lighthouse/run.sh`, CI step `lighthouse`)
measures the pages in `scripts/lighthouse/lighthouserc.json` in Lighthouse
mobile, on the built site behind nginx with gzip, and fails when a page stays
below the budget of the global agent rules (95 for performance, 100 for
accessibility, best practices and SEO, the median of three runs) after one
retry; docs/testing.md says how the retry works, when a busy host's miss passes
and how to measure a few pages. `scripts/lighthouse/runner.ts` drives Lighthouse
in one Chromium and skips a page's third run when the first two already settle
every median (`scripts/lighthouse/verdict.ts`); each run's report lands in
`.lighthouseci/reports/`. On 2026-10-21 every page scored 96 or more for
performance and 100 for the rest. After a deploy, `deno task lighthouse:live`
measures the live site the same way in the mobile and the desktop profile
(docs/deploy.md).
