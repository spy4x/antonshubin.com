---
title: "Why does my radio selection reset after hydration?"
description: "A radio can lose an early click when Preact renders again. Read the checked input on mount and test the next render in Playwright."
tldr:
  - "You clicked Yearly before JavaScript loaded. The browser checked it, but my Preact pricing table still thought you wanted Monthly."
  - "On mount, I read the checked radio inside the table’s fieldset and copy the matching billing period into the signal."
  - "To catch a reset, make the parent render again without touching the radio."
intro: "You click Yearly, see the yearly price and go on reading. How long do you have to keep an eye on a radio button to make sure it stays checked?"
coverImage: "/img/blog/radio-reset-after-hydration/cover.png"
coverAlt: "A spring pulls the checked Yearly button back toward Monthly."
coverSize: "720x302"
publishedAt: "2026-12-27"
readTime: 2
topic: "developers"
relatedTool: "preact-components"
---

![Yearly is selected and the Pro plan costs €120 per year.](/img/blog/radio-reset-after-hydration/yearly.webp "I clicked Yearly while the browser was still waiting for JavaScript.")

You click Yearly. Pro goes from €12 a month to €120 a year. Your radio selection
can reset after hydration because the component missed the click. The next time
its parent renders, it can put Monthly right back.

I mentioned slow phones in
[why I built my own Preact component library](/blog/preact-component-library-without-shadcn).
Here’s the part I like about this bug. You can take a screenshot like the one
above and everything looks perfect. You can even write a passing test for it.

## Why does the price change if Preact missed the click?

In [preact-components](/tools/preact-components), the server sends both Pro
prices. The browser checks the radio you clicked, and
[CSS hides the other price](https://github.com/spy4x/preact-components/blob/330ec71f11b13f942a6b8c51dd123cc5b84bfc8c/ui/billing.tsx#L259-L262).
You can do that all day with JavaScript off.

When Preact takes over the HTML,
[the old table](https://github.com/spy4x/preact-components/blob/e566aaa25b7534a6bf380274cd640f57d5cece5a/ui/billing.tsx#L395-L424)
starts with Monthly in `useState`. The radio’s `onChange` handler would update
it, but you clicked before there was a handler. On the next render Preact reads
that state to decide which radio gets `checked`.

## How do I keep the early click?

I put a ref on the fieldset around the two radios. The table now stores the
billing period in a signal. It still starts at Monthly, so I need to tell it
what you clicked. Here’s the
[fix in PricingTable](https://github.com/spy4x/preact-components/blob/330ec71f11b13f942a6b8c51dd123cc5b84bfc8c/ui/billing.tsx#L395-L430).

```tsx
useLayoutEffect(() => {
  const checked = switchRef.current?.querySelector<HTMLInputElement>(
    "input:checked",
  )
  const selected = intervals.find((each) =>
    INTERVAL_KEYS[each] === checked?.value
  )
  if (selected !== undefined) interval.value = selected
}, [])
```

1. On mount, read the radio that’s checked now. A page can have several pricing
   tables, so I only look inside this fieldset.
2. Match its value against the billing periods the plans actually offer. If
   nothing matches, leave the default alone.
3. Copy the match into the signal. The next render now gets Yearly from the same
   place it used to get Monthly.

## How do I test the next render in Playwright?

If I wait for the page to load and then click Yearly, I’m testing `onChange`. I
want to click while it’s missing.

1. In Playwright,
   [hold back the JavaScript requests](https://github.com/spy4x/preact-components/blob/330ec71f11b13f942a6b8c51dd123cc5b84bfc8c/pages/e2e/ui/shared.ts#L84-L114)
   and reload with `waitUntil: "commit"`. Waiting for the load event here would
   leave me waiting for the very scripts I’m holding up.
2. Click Yearly. Check that it’s selected, that the yearly Pro card is visible
   and that the monthly Pro card is hidden.
3. Release the scripts and wait for the guide’s `html[data-hydrated="true"]`.
   Check
   [Make onChoose fail](https://github.com/spy4x/preact-components/blob/330ec71f11b13f942a6b8c51dd123cc5b84bfc8c/ui-guide/sections/billing.tsx#L95-L146).
   That checkbox makes the parent render again. It has absolutely no business
   changing your billing period.

Here’s the bit of the
[browser test](https://github.com/spy4x/preact-components/blob/330ec71f11b13f942a6b8c51dd123cc5b84bfc8c/pages/e2e/ui/pricing-table.spec.ts#L104-L132)
that runs on either side of hydration.

```ts
if (before) {
  await demo.locator("label:has([data-pricing-interval=year])").click()
} else {
  await demo.locator("[data-e2e=pricing-fail-toggle]").check()
}
if (
  !await demo.locator("[data-pricing-interval=year]").isChecked() ||
  !await demo.locator("[data-plan=pro-year]").isVisible() ||
  await demo.locator("[data-plan=pro-month]").isVisible()
) {
  const step = before ? "Before hydration" : "After the parent render"
  throw new Error(
    `${step}: expected Yearly checked and only the yearly Pro price visible`,
  )
}
before = false
```

I ran those steps in Chromium against both versions. On `e566aaa2` I took an
extra look right after hydration, before touching the checkbox. Yearly was still
checked and Pro still cost €120 a year. A test that stopped there would have
passed.

Then I ticked the checkbox. Back to Monthly and €12. On `330ec71f`, Yearly
stayed checked, the €120 card stayed visible and the €12 card stayed hidden.

I also check that the demo’s `onChoose` counter still says zero. I only asked
how much it costs.
