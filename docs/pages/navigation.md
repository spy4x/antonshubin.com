# Navigation

`lib/nav.ts` is the only list of navigation destinations (#185): the desktop
rail, the phone tab bar, the phone More dialog and the footer's Site group all
read it, so changing a destination is one entry there. `components/Nav.tsx`
renders `@spy4x/preact-system`'s `Rail` in its labels variant (#433), an 88px
column of 80px cells with the same current fill as the apps, on the server with
no island: More opens its `<dialog>` through the button's `command`/`commandfor`
invoker, and a backdrop tap closes it through `closedby="any"`. The column holds
the portrait with "Anton" (a `RailEntry` in the `top` slot, linking home) and
Search (a `RailEntry` under the portrait, linking `/search` with `mod+k` and `/`
shortcuts), then `railItems` (with the tab-only Search item hidden from the
desktop rail in CSS), then Contact (a `RailEntry` in the `bottom` slot); the
phone tab bar holds Work, Services, Search, Writing and More. No navigation
entry is a call to action or carries the accent (#529): Book buttons live in the
page body. There is no Links control (#293): More lists pages only (Home, About,
Tools, How I work, Infrastructure, Contact), and the profiles and feeds live in
the footer. Each page has one "you are here" mark per screen size (#561). On a
phone, Home, About, Infrastructure and Contact are `sheetOnly` items, so the
More tab is their page's one mark, and the phone header's links are never
current (a fixed `aria-current="false"`, so Fresh's renderer does not mark them
itself). Links outside the navigation are never current either (#692): the
footer's links, the site `Button` and every page link to `/` or to the page's
own section (the breadcrumb, a post's byline and topic) carry the same fixed
"false". The one exception is the Topics filter row (`LinkChips`,
`aria-label="Topics"`) on `/blog` and `/blog/topic/<id>` (#728), where the
active filter chip carries `aria-current="page"` and every other chip carries
`aria-current="false"`. On desktop, the portrait is the current page on Home and
the current section (`aria-current="true"`) on About and Infrastructure, which
the column does not list (`portraitCurrent()` in `lib/nav.ts`). The icons come
from `@spy4x/preact-icons`. Keep the markup small, because under
`scripts/lcp.ts`'s network profile every extra KB on every page measurably
delays the home page's LCP element. The phone header (photo and name on the
left, a quiet Contact link on the right) is plain markup in
`components/Layout.tsx`; the time zone is in the footer. Contact
(`CONTACT_LABEL`, `contactHref()`) goes to `/book` in the same tab, is current
in the rail and the sheet only there, and carries `data-nav-contact`
(`data-header-contact` in the header), never `data-primary-book`; with
`SCHEDULE_URL` unset it goes to that page's written brief (`/book#brief`). The
footer's Contact group links the same page. `test/nav.test.ts` checks all three,
the one mark per screen size and no mark in the page or the footer, on every
page.
