# Client work and project pages

## Work section

`/work` (#188, `routes/work/index.tsx`) opens with "Work" and then "Client
work". The client count, Highlights and Archive come from `lib/work.ts`'s
`clientWork()`. Between the two lists, "Products I build and run" links to
Pursekin, Seed and Issuemill. This section also appears when the client list is
empty. My own projects have their pages at `/tools/<slug>` since #273
(`lib/tools.ts`; their old `/work/<slug>` URLs answer 301), and `/work/<slug>`
serves client projects only (`findWorkProject()`). `lib/work.ts` derives project
data from `lib/data.ts` and `lib/testimonials.ts` and defines the Work title and
description.

The visible breadcrumb is one "‹ Work" back link on pages two levels deep
(`components/Breadcrumb.tsx` renders nothing for a trail of two items), so a
case page has it and `/work` has none; every page keeps its `BreadcrumbList`
JSON-LD, whose last item is the page name, not the full `<title>`.

The highlights are cards, in `highlightSlugs` order (`lib/data.ts`; the home
page takes the first three), each with the picture from the project's optional
`cardImage` (a WebP about 720px wide made from its first screenshot; a phone
shot is centred on a Lamp panel, and without one the card shows the logo). Only
the first card image is eager, and none has `fetchpriority`. The archive is a
dated list. Each project's one link is its title, and the status marks come from
`lib/work.ts`'s `projectStatus()`, which the fact card uses too. The page
carries a `CollectionPage` whose `ItemList` names every client project in page
order, each pointing at its page's `#project` node, with no review markup.
`test/work-index.test.ts` checks the built page.

## Project page

Every `/work/<slug>` page is built on the shared case frame in
`components/case-frame/` (#523), like the tool frame: `routes/work/[slug].tsx`
renders `CaseFrame` with its default middle, and a custom page is
`routes/work/<slug>.tsx` (Fresh matches it first) with its own middle as
children. The order: "‹ Work"; the hero (`CaseHero.tsx`: the top line "For
{client} · {years}" with role and `StatusMark`, a real `<h1>` with the logo mark
and the project's `kind` line (`lib/data.ts`, words only from its description,
`lib/data.test.ts` checks) on a second line, the outcome as the lead
(`projectLead()`) with its note, one secondary link to the live product or the
report, and the first screenshot in the library's `WindowFrame`, `plain`, or the
phone frame for a phone screen; it is the page's one eager,
`fetchpriority="high"` image, sized from `screenshotSize` or `heroSize`); the
middle; the client's reviews ("What {client} said"); "How it is built" (the
stack) beside the fact card (`components/ProjectFactCard.tsx`: Client, Role,
When, Status, Live site, Book, "Similar work today"); "More client work"
(`relatedProjects()`, three cards) and the closing band ("Building something
like {name}?", the project's first review or one promise above Book, the catalog
link, the brief with `?service=` and How I work). Book appears in the card and
the band only. The default middle is the strip of the other screenshots
(`islands/ImageGallery.tsx`, every image lazy, the first included, so none
competes with the hero; the counter numbers them among all the screenshots),
then "What I built"; the 2014–2018 projects put the reviews between them
(`reviewsFirst()`). It shows no video, so a project with `videoURL` has its own
route. `/work/sogroya` shows its four steps as the library's `ScreenTour`
(`islands/CaseScreenTour.tsx`, the hero, sends `case-try`) and "What I built".
`/work/truth-or-dare` shows "One backend for every app", an architecture map in
server HTML (`components/DareChatMap.tsx`, no island): a `RadioChips` pick
lights the boxes and arrows of a flow through `:has()` rules, and every label,
verb and sentence is a phrase of the description (`lib/darechat-map.ts`, checked
by its test). `/work/foodrazor`'s hero is the library's `YouTubeVideo`
(`islands/CaseYouTube.tsx`) behind a self-hosted poster, which loads the
`youtube-nocookie.com` player only on press, then a Phone/Desktop switch over
the walkthrough (`islands/CaseDeviceTour.tsx`, `lib/foodrazor-tour.ts`). A tour
that is not the hero loads its screenshots lazily. The `<title>`, meta
description, OG card and llms lines come from `lib/case-page.ts`
(docs/seo-ai-crawlers.md §7). The strip's and the tour's classes are in
`assets/styles.css`'s `@source inline` lines, and
`test/library-classes.test.tsx` renders them. A margin note inside the narrow
fact card uses `WithNote`'s `note-stack` class. `test/work-page.test.ts` checks
the built pages.

A hero file wider than the phone needs gets an 800px copy next to it and
`heroSrcset` in `lib/data.ts` (#845): the 1600px file made Lighthouse's phone
run score 0.94 on `code-review` and `truth-or-dare`. `test/hero-size.test.ts`
checks each entry's width and ratio.

A project logo drawn for a light background (a near-black wordmark, a navy mark)
gets `logoPlate: true` in `lib/data.ts`: the /work card and the project page
then render it on a light plate (`bg-parchment rounded-lg`). Today that is Roley
and Sogroya; `test/work-index.test.ts` pins that list across client projects and
tools. No per-project inline logo styles.
