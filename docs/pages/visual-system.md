# Visual system

The rules every change keeps are in `AGENTS.md` "Visual system"; this is the
detail behind them. Type is in [type.md](type.md).

`assets/styles.css`'s `@theme` block is the only place a colour is defined
(#184): Ink, Desk, Paper and Lamp are the four dark surfaces (page; rail, bar
and closing bands; cards; active nav item and sheet), Rule and Rule strong are
hairline and control borders, Parchment and Graphite are primary and secondary
text, Accent (`#f97316`, Ink text on it, hover `#fb923c`) is the one
filled-button colour, and Sage, Mist and Brick are status colours (ready/live,
beta/info, risk/error). Every class in `routes/`, `components/` and `islands/`
uses these tokens (`bg-ink`, `text-parchment`, and so on) — a raw Tailwind
palette colour (`slate-*`, `gray-*`, `orange-*`) showing up again is a
regression, not a style choice. Page and section containers take one of two
widths (#657), reading `max-w-2xl` for running prose and wide `max-w-6xl` for
grids, tables and maps (`test/container-widths.test.ts`); `:root` sets
`color-scheme: dark`, and one `prefers-reduced-motion: reduce` rule in
`assets/styles.css` stops every animation and transition.

## Buttons

`components/Button.tsx` is the one button component: a plain `<a>` or `<button>`
(defaulting to `type="button"`, or `type="submit"` / `type="reset"` when passed)
styled with `buttonClassesJoined` from `@spy4x/preact-ui/button-classes` (#371,
#717, #658) on the library's `sm` / `md` / `lg` size scale (`md` by default;
`BookCallLink` defaults to `lg`), so buttons get consistent padding, gap, text
size, and 44 px phone tap targets on `sm`, `md` and `lg` without call sites
hand-sizing them. It avoids `@spy4x/preact-ui/button`'s `Button`, which uses
`cn()` since 15.0.0 and would pull tailwind-merge into every island that shows a
site button. `variant` defaults to `secondary` (the library's `ghost` plus a
Rule strong border: the library's `outline` fills itself with Paper);
`variant="primary"` (the accent fill, Ink text) is reserved for the Book action
in the page body, and a primary button carries `data-primary-book` — the marker
`test/visual-system.browser.test.ts`'s "the accent colour is a background only
on Book buttons in the page body, never in navigation" guard looks for, instead
of guessing from text content or element shape. With `href` it renders an `<a>`,
without one a `<button>`. `buttonClassesJoined` appends a caller's classes after
its own with `join` instead of merging them, so `SITE_VARIANT` replaces the
library's `rounded-md` with `rounded-lg!` (important; no call site sets a
radius), and the library's `font-medium` already renders 600 here (below). Never
add a second class for a property the library sets without `!`: two Tailwind
classes for the same property in one `class` attribute resolve by their order in
the compiled stylesheet, not in the attribute. `components/BookCallLink.tsx`
(every "Book a call" link on the site) renders this `Button`, to `/book` in the
same tab unless the page passes its own `href` (#387: never the scheduler, never
`target="_blank"`), and renders nothing while `SCHEDULE_URL` is unset unless a
page passes its own `href` (`test/action-wording.test.ts` checks every
`data-primary-book` link). `buttonClass(variant, size, extra)` is the same class
string for an element that is not a `Button`: a few plain links. Because
`buttonClassesJoined` composes classes with `join`, not `cn()`, an island that
renders or imports `Button` ships no tailwind-merge. Never call `cn()`
(tailwind-merge, about 28 KB) from code an island imports; use it only in
server-rendered components. `test/library-classes.test.tsx` fails when a site
button misses the library's size classes, carries the library's `outline` fill,
when one of the library's `dark:` classes gets a rule (Tailwind's `dark:`
follows the system theme and the site maps no accent step 600 or 700), or when
tailwind-merge reaches a client chunk.

The copy buttons on `/pay` and the tool pages are the library's `CopyButton`
(`islands/CopyButton.tsx`), in its `outline` look with the site's radius: the
one site button filled with Paper. Its width follows its label, so in a wrapping
row give it `COPY_LABEL_WIDTH` (`components/InstallLine.tsx`), or put it on its
own line, or it jumps when it reads "Copied" (`test/copy.browser.test.ts`).

## Library tokens and classes

The library's components are coloured by the `:root` block under `@theme` in
`assets/styles.css`: each library token (`--color-surface`, `--color-success`,
`--color-accent-900`, ...) points at a site token, so `@theme` stays the only
place a colour is written. The selection tokens (`--color-selected*`) are Lamp
and Parchment, never the accent, and the focus ring (`--color-ring`) is
Parchment. A focused link with no focus classes of its own, or a focused jump
target (`:target:focus`, not `-visible`, #1067), gets a 2px `--color-ring`
outline from one base-layer rule (#765), drawn on each line a wrapping link
spans. `vite.config.ts` splices the library's `preset.css`'s "Colour atoms"
section into the stylesheet (in reference mode); its `tokens.css` is not
imported: since 2.0.0 it sits in a layer under `@theme` and no longer overrides
the site, but the site maps every token it reads anyway, and the file added 10.6
KB to the built stylesheet. Tailwind never scans the library, so
`assets/styles.css` lists the classes of the modules the site uses in
`@source inline(...)` lines; `test/library-classes.test.tsx` fails when a class
a library component renders has no rule. `--font-weight-medium` is 600, since
the site ships no Geist 500 file.

## Form fields

The brief (`islands/LeadForm.tsx`) and the newsletter signup
(`islands/NewsletterForm.tsx`) put native controls with the library classes
`pc-input`, `pc-textarea` and `pc-select` inside `@spy4x/preact-ui/field`'s
`Field` (#1049). `Field` draws the label, the `*` of a required field, the hint
and the error under the control. Never use the library's `Input`, `Textarea`,
`Select` or `EnhancedForm`: they bring tailwind-merge into the client chunks,
which `test/library-classes.test.tsx` forbids.

- A control that is `Field`'s child needs a spread (`<input {...control} />`).
  Without one, Deno's precompile JSX turns it into a string on the server, and
  `Field` cannot give it its id, `required` or ARIA attributes.
- With a function as its child, `Field` wires nothing: set `id`, `required`,
  `aria-invalid` and `aria-describedby` by hand, as the newsletter form does.
- Both forms stay editable before hydration (#1101). They read values from the
  DOM and enable submit once the handler is ready. The brief's initial text sits
  between the textarea tags so it appears before the scripts run.
- Only a wrong value marks a field `aria-invalid` (Brick border). A server or
  network failure is text without the border.
- `--color-placeholder` is Graphite and `--color-primary-muted`, a focused
  field's border, is Parchment.

## Status marks

`@spy4x/preact-ui/status-mark`'s `StatusMark` renders a shape plus a word for a
project or tool status (`in-use`, `ready`, `beta`, `wip`, `paused`, `archived`,
`outcome`, `known-issue`, `live`, `offline`) — never colour alone; the tone
colours the shape only, and the word keeps the surrounding text colour. Used on
`routes/work/index.tsx`, the tools pages, the home page and in the project
page's fact card (`components/ProjectFactCard.tsx`: live, offline or archived).
`components/CiPill.tsx` draws it inside the library badge's grey pill.
