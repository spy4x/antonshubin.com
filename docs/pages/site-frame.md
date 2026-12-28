# Site frame

The frame is what every page shares (#293). `components/Layout.tsx` renders the
nav, which owns `<main>`, and puts the phone header and the page
(`#main-content`) inside it; `components/Footer.tsx` goes in the `Rail`'s
`footer` slot, after `<main>`, so it keeps its `contentinfo` landmark. The
footer is the library's `SiteFooter`, server markup on Desk with five parts:
identity (name, `ROLE`, `LOCATION` and `TIMEZONE_LABEL`, the NeatSoft invoices
sentence), four link groups, each a `<nav>` named by its `<h2>`, Site
(`lib/nav.ts`'s `siteItems` plus Privacy), Contact, Elsewhere and For machines,
and the copyright line. An `http` link opens in the same tab and shows an icon.
Below 768px the tab bar is docked at the window's foot. `assets/styles.css`
makes its dock (the bar and the fade above it) `position: fixed` instead of the
library's sticky, because axe's target-size rule (and so Lighthouse) counts a
sticky bar's links as covering the links under it, and pads the shell by the
dock's height so the footer still clears it.

- Subscribe follows Writing in Site and links to `/blog#newsletter-heading`.
- `lib/profiles.ts` is the only list of profile URLs. The footer's Elsewhere
  group (`footerProfiles`), the `/book` side panel's email, Telegram and Upwork
  links and the Person JSON-LD's `sameAs` (`sameAsUrls`) read it; `profile(id)`
  throws on a typo. A new profile is one entry there.
- `lib/pages.ts` is the only list of core pages: `CORE_PAGES`
  (`lib/cache-control.ts`) and the sitemap's static entries read it through
  `pagesFor(surface)`. An entry is in both unless its `notIn` says why not
  (`/tools` has its own one-hour cache tier, `/pay` is not for search). A new
  page is one entry there, not two edits. Its meta description is in
  `lib/page-descriptions.ts`, which the route's head and site search both read.
- `components/Breadcrumb.tsx` renders one "‹ Section" back link on a page two
  levels deep, first in the content column, under the nav's word for the section
  (`lib/nav.ts`'s `navLabel()`); the `BreadcrumbList` JSON-LD is unchanged.
- `components/NotFound.tsx` is the one not-found page: `routes/_404.tsx` and the
  `[slug]` routes of blog, work, catalog, tools and hackathons (which answer 404
  themselves) render it. It has a title, one H1, up to three closest matches
  from the search index (`notFoundMatches()`), a search trigger link for the
  missing path's words, buttons to Work, Tools and Writing with the requested
  section's button first, and an email line.
- `components/SiteSearchHost.tsx` is the single site-wide `SiteSearch` dialog
  (with its own trigger hidden). It is not an island: `Layout.tsx` renders
  `components/SiteSearchLoader.tsx`, whose inline script imports
  `components/search-mount.tsx` once the page has loaded and is idle, or at the
  first click or hotkey, which then opens the dialog with what was typed
  meanwhile. Until then the pressed trigger is `aria-busy` (every search entry,
  for a hotkey), "/" is text, Backspace edits those words, Enter does nothing,
  and Escape or focus on another link or control cancels the press; if the
  import fails, the press goes to the link or to `/search`. The dialog waits up
  to 3 s for `assets/palette-demo.css`, and a waiting press fetches the dialog's
  own code beside it. Search asks for no JavaScript before a page's `load`
  event. Plain left-clicks on `[data-nav-search]` or `[data-search-trigger]`
  open it via `openSiteSearch()`, and `/search` renders the no-JS results page
  over the same index that `/search.json` serves. Ctrl+K and `/` open it on
  every page but `/tools/preact-components`, whose own palette demo has those
  keys (`searchHotkeys()` in `lib/nav.ts`).
- `lib/search-index.ts` builds that index, which stays under 100 KB gzipped. A
  post's section carries only its first 60 characters, so a phrase deeper in a
  section is not findable. `test/search.test.ts` fails when a sitemap URL is
  missing or the file is over budget; lower the cap then.
- `components/ServerError.tsx` is the one server-error page (#781).
  `routes/_middleware.ts` renders it when a route throws, so it gets the CSP,
  `no-store` and `noindex` headers; `routes/_500.tsx` renders it for an error
  thrown before that middleware runs and for a 4xx, other than 404, that it
  passes on. Both log the failure and show its id on the page
  (`lib/error-log.ts`, `docs/deploy.md` "Server log"); a 4xx gets neither.
  `test/server-error.test.ts` throws through `routes/__error-probe.ts`, inert
  unless `SITE_ERROR_PROBE=1`.
- `routes/privacy.tsx` says only what the code proves, plus Anton's own
  retention rule and mail server (#301), in "How long things are kept". Change a
  sentence only together with the code or the rule it describes.
- The site-wide skip link is the `Rail`'s, worded "Skip to main content". It is
  hidden by `routes/_app.tsx`'s inline critical CSS, whose unlayered `.sr-only`
  rule would beat Tailwind's layered `focus:not-sr-only`. That rule is
  `.sr-only:not(:focus)` for this reason; `test/frame.browser.test.ts` checks
  the link shows when focused.

`test/frame.test.ts` and `test/frame.browser.test.ts` guard all of this.
