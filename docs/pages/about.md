# About page

`routes/about.tsx` (#294) uses the project page's frame: the `<h1>` "About Anton
Shubin" and a lead line, then the portrait (the page's one eager,
`fetchpriority="high"` image, cropped to 4:3) and a sticky `FactCard` with Book
in the right column, first at 390px. The main column holds the career in four
dated steps, two client reviews (`corecircle-1`, `foodrazor-2`, quoted nowhere
else but their own project pages), what Anton runs himself, one paragraph about
life outside work, and how to pay; `ClosingBand` ends the page. Book appears in
the card and the band only. The story, the page name and the meta description
live in `lib/about.ts`, which `/llms-full.txt` and `deno task og` read too; the
city is `lib/config.ts`'s `LOCATION`. The story leaves out the 2022 post's
income figures, the loan, the 80/20 split and the "leave freelance" goal, and
`lib/about.test.ts` fails if one comes back. `/about` carries the site's only
`ProfilePage` JSON-LD (`components/SEOHead.tsx`); `/` carries a `WebPage` about
the Person instead. `test/about.test.ts` checks the built page and that no other
sitemap page has a `ProfilePage`. It is linked from the phone More sheet and a
top line on the 2022 post.
