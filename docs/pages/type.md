# Type

Literata 600 for headings — `h1`-`h3`, `.h1`, `.h2` in `assets/styles.css` set
`font-family: var(--font-heading)` directly, so a heading can't accidentally
render in a Tailwind utility's font: Tailwind wraps its own utilities in
`@layer utilities`, which always loses to unlayered CSS like this rule
regardless of selector specificity. IBM Plex Sans for body text, nav and
buttons. Literata italic for margin notes and the Cyrillic tool marks (the
`.margin-note` utility, wired up by `components/Note.tsx` since #186; the
Cyrillic tool marks are still a later redesign issue). Tabular figures for
prices, via `font-variant-numeric: tabular-nums` on the `.price` utility. IBM
Plex Mono only for `code`, `pre` and `kbd`. Plex Sans ships only the 400 and 600
weights: `font-medium` (500) has no file and renders as 400, so use
`font-semibold` for anything meant to look bold.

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
`fetchpriority="low"` — because the home page's actual LCP element is the hero
`<img fetchpriority="high">`, not text, and any early request competes with it
for bandwidth. The hard "LCP no worse than before" rule beats issue #184's
original preload suggestion here; see the #184 PR body for the numbers.

**Fallback faces use real metrics, not guesses.** Each web font is followed
immediately by its fallback faces in the font stack, one face per group of local
fonts that share metrics, so each resolves on more than one OS: Georgia, then
Times New Roman or Liberation Serif, then Noto Serif, then DejaVu Serif for
Literata; Arial, Helvetica, Liberation Sans or DejaVu Sans, then Noto Sans for
Plex Sans. The Georgia and Arial faces' `size-adjust`/`ascent-override`/
`descent-override`/`line-gap-override` values are computed with the same formula
Fontaine/next/font use, from each web font's own OS/2 and hhea metrics (read
straight from the `.woff2` files with `npm:fontkit`) against Georgia's and
Arial's published metrics (`@capsizecss/metrics`). The Times, Noto Serif and
Noto Sans faces' `size-adjust` is a measured width ratio (#501, see the comment
in `assets/styles.css`), because Georgia's numbers made the SaaS MVP page's H1
wrap differently and shift. Not guessed. Measured under the slow-network profile
in [docs/testing.md](../testing.md) "Measuring LCP", layout shift from the swap
is effectively zero (cumulative layout shift ≈ 0.0004 on `/` at 390px).
`lib/csp.ts`'s `font-src 'self'` already covered same-origin font files —
self-hosting needed no CSP change.
