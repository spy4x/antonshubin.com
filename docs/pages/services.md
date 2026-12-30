# Services pages

`/catalog` ("Services" in the rail, H1 and breadcrumb) and `/catalog/<slug>`
(#271) keep their URLs. The item page has the project page's frame: the H1 and
the item's `outcome` as the lead, `components/ServicePriceCard.tsx` (built on
`FactCard`, first at 390px, sticky from 1024px: the price rows from
`priceRows()`, time, stack, the promises from `catalogPromises()`, Book and
"Send a written brief"), then the scope (included and not included side by
side), "How it starts" (`startSteps()`: SaaS MVP and Strategy only), the
`alsoCovers` kinds of work as H3s whose ids are fragment targets, who it is for,
"Projects this fits", the work sold under it (`projectsForCatalog()` in
`lib/work.ts`, at most three `MoreWorkCard`s plus one `TestimonialCard`; none
for the "Should I build this?" session, whose page would imply a client bought
one), one "Next step" link (`CatalogItem.next`) and the closing band. The index
is a 2×2 comparison from 1024px. Each card shows the audience, the `outcome`,
the price, its own promise line (the `catalogPromises()` titles, never one line
for the whole page) and the item's three plain `cardPoints`, then the "Client
work" line (`data-catalog-work`: one project from `projectsForCatalog()`, when
the item has one) and one details link; `includes` stays on the item page
(#541). From 1024px each card is a CSS subgrid spanning seven rows of the list's
grid, so the two cards of a row line up block by block and their checklists
start at the same height (#547). SaaS MVP and Fractional CTO, the items with two
or more promises, open their main column with "What you can count on" (a compact
`PromiseTimeline`, whose links are the promise titles alone), then "How it
starts" and "Why it costs less" where the page has them, then the scope with
`desc` under its heading; there the card's Promises row is hidden below 1024px
(`promisesInBody`), so a phone shows the promises once. A retired slug answers
301 to the fragment of the section that absorbed it, so `alsoCovers` ids and the
`how-it-starts` id must not change without editing `catalogRedirects`. The two
action wordings are `BOOK_LABEL` and `BRIEF_LABEL` in `lib/nav.ts` (see "One
wording per action" in `AGENTS.md`); the brief link is `briefPath(slug)`. A
promise shown for a service is the owner's decision (`catalogPromises()`): the
"Should I build this?" session and the audit show the refund only (#301). The
paid session is booked through the brief, because mig takes no payment: its "How
it starts" is brief, invoice, call, notes. The SaaS MVP page is the one hire
page (#484): "SaaS MVP development" above the H1, a quotable lead (price, time,
ownership), "Why it costs less" and six questions with a `FAQPage` after the
next-step link, all from `lib/saas-mvp.ts`; `components/Questions.tsx` draws the
questions, folded (the library's `FaqList`), here, on How I work and on Why not
just AI. `test/services.test.ts` checks the built pages;
`test/services.browser.test.ts` checks the Promises row at 390px and 1440px, the
card alignment and the timeline's link names. An `alsoCovers` entry may name a
blog post (`post`), linked by its title under the entry's text;
`lib/catalog.test.ts` fails on a slug with no post.

Only the SaaS MVP page introduces Pursekin as my own app before the three client
cards under "Work under this service". It links to the app's tool page, its
cloud plans and the article on when to use a SaaS starter.
