# Type

Literata 600 for headings — `h1`-`h3`, `.h1`, `.h2` in `assets/styles.css` set
`font-family: var(--font-heading)` directly, so a heading can't accidentally
render in a Tailwind utility's font: Tailwind wraps its own utilities in
`@layer utilities`, which always loses to unlayered CSS like this rule
regardless of selector specificity. Geist (the house body face,
preact-components `docs/design-language.md`, #656) for everything else: body
text, leads, card outcome lines, pull quotes, figures, nav and buttons; a
`font-heading` class goes only on a title (a post or promise title in a list, a
card's heading line). Literata italic for margin notes, post blockquotes and the
Cyrillic tool marks (the `.margin-note` utility, wired up by
`components/Note.tsx` since #186; the Cyrillic tool marks are still a later
redesign issue). Tabular figures for prices, via
`font-variant-numeric: tabular-nums` on the `.price` utility. Geist Mono only
for `code`, `pre` and `kbd`. The site ships Geist 400 and 600 only, and
`--font-weight-medium` is 600, so `font-medium` and `font-semibold` both
draw 600. The writing column is `40.8em`, not `68ch`: Geist's zero is wider than
Plex's, and `ch` measures the zero. Geist Mono sets about 12% wider than Plex
Mono did, so code in a post's table is `0.8em` (the prose's is `0.9em`) to keep
the #609 column widths.

**No word with "rn" at 14px on a line a visitor reads to decide.** On a 1x
screen Geist's "rn" at 14px reads "m" ("earned" as "eamed"), and letter spacing
up to 0.06em did not part it in Graphite (#765). Such a line uses `text-caption`
(15px, the `--text-caption` token): the home proof line and the /why-not-just-ai
figure captions. Inline code in a post is an inline-block chip, so it moves
whole to the next line instead of breaking at its hyphen. The blog's chart SVGs
name Geist first, then Arial, Helvetica, Liberation Sans and DejaVu Sans (the
fallback faces' own local fonts, since an image cannot use the site's
`@font-face` rules); `test/blog-svg-fonts.test.ts` fails on any that names Plex.

All three are self-hosted under `assets/fonts/` (Latin and Cyrillic subsets,
from `@fontsource`'s pre-split files — their `unicode-range` values are copied
verbatim; OFL licence files sit alongside the `.woff2` files), referenced from
`assets/styles.css` with a relative `url()` so Vite content-hashes them into
`/assets/*` the same as every other asset (see "Cache-Control headers" in
docs/cache-control.md for why that matters) — never `static/fonts/`, which isn't
Vite-processed. `font-display: swap` plus the fallback faces below keep first
paint fast and the layout stable while the real fonts load.

**No `<link rel="preload">` for any font.** Measured, interleaved,
fresh-browser-per-sample (`scripts/lcp.ts --ab`) comparisons against
`origin/main` proved a font preload made the home page's LCP worse, under CPU
throttling and a throttled network alike, even deprioritized with
`fetchpriority="low"` — because the home page's LCP element was then the hero
`<img fetchpriority="high">`, not text, and any early request competes with it
for bandwidth. The hard "LCP no worse than before" rule beats issue #184's
original preload suggestion here; see the #184 PR body for the numbers.

**The home H1 does not wait for Literata.** Since #615 the phone LCP element is
the H1's claim line, and it paints in the fallback face at first paint: LCP
equals first contentful paint, and Literata 600 finishes loading about 550 ms
later under the slow-network profile. What gates it is the stylesheet. An A/B
with the Literata 600 Latin face removed entirely measured the same LCP as
`main` (network median 1444 ms both, CPU 232 ms both, n=15, #874), so a smaller
subset or a closer fallback face cannot paint it sooner.

**Fallback faces use real metrics, not guesses.** Each web font is followed
immediately by its fallback faces in the font stack, one face per group of local
fonts that share metrics, so each resolves on more than one OS: Georgia, then
Times New Roman or Liberation Serif, then Noto Serif, then DejaVu Serif for
Literata; Arial, Helvetica, Roboto (Android), Liberation Sans or DejaVu Sans,
then Noto Sans (Linux desktops) for Geist. The Georgia and Arial faces'
`size-adjust`, `ascent-override`, `descent-override` and `line-gap-override`
values are computed with the same formula Fontaine/next/font use, from each web
font's own OS/2 and hhea metrics (read straight from the `.woff2` files with
`npm:fontkit`) against Georgia's and Arial's published metrics
(`@capsizecss/metrics`). The Times, Noto Serif and Noto Sans faces'
`size-adjust` is a measured width ratio (#501, see the comment in
`assets/styles.css`), because Georgia's numbers made the SaaS MVP page's H1 wrap
differently and shift. Not guessed. Measured under the slow-network profile in
[docs/testing.md](../testing.md) "Measuring LCP", layout shift from the swap is
effectively zero (cumulative layout shift 0.0011 on `/` at 390px with Geist,
#656; 0.0003 with Plex before it). `lib/csp.ts`'s `font-src 'self'` already
covered same-origin font files — self-hosting needed no CSP change.
