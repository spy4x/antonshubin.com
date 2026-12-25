// Browser-driven guards for the visual system (#184): typography, the
// accent colour's one reserved use, and that the self-hosted fonts actually
// load. None of this is checkable from raw server-rendered HTML — it needs
// computed styles and `document.fonts`, same reasoning as
// test/a11y.browser.test.ts and test/contrast.browser.test.ts. Runs under
// `deno task test:browser`, sharing test/browser.ts's Chromium launch.
import {
  assert,
  assertEquals,
  assertStringIncludes,
} from "jsr:@std/assert@^1.0.0"
import type { Browser, Page } from "playwright"
import { startSite } from "./harness.ts"
import { launchChromium, newPage, WAIT_MS } from "./browser.ts"

/** Booking buttons only render when SCHEDULE_URL is set (#175) — same
 * placeholder test/contrast.browser.test.ts uses. */
const PLACEHOLDER_SCHEDULE_URL = "https://cal.example.com/book"

/** A handful of representative pages, covering headings, nav, buttons and
 * body text in different contexts — the same sampling reasoning
 * test/csp.browser.test.ts and test/contrast.browser.test.ts use rather than
 * crawling the full sitemap on every push. */
const PAGES = [
  "/",
  "/catalog",
  "/how-i-work",
  "/blog/ship-it-today",
  "/tools",
  "/tools/ts-libs",
  "/tools/seed",
  // The ThemePreview frame repaints its buttons in the library's own brand.
  "/tools/preact-components",
]

Deno.test("no monospace font renders in a heading, nav item or button (#184)", async () => {
  const site = await startSite({
    env: { SCHEDULE_URL: PLACEHOLDER_SCHEDULE_URL },
  })
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page: Page = await newPage(browser)
    try {
      for (const path of PAGES) {
        await page.goto(`${site.origin}${path}`, {
          waitUntil: "networkidle",
        })
        const offenders = await page.evaluate(() => {
          const selectors = [
            "h1",
            "h2",
            "h3",
            "nav a",
            "nav button",
            "button",
            'a[class*="rounded-lg"]',
          ]
          const found: string[] = []
          for (const el of document.querySelectorAll(selectors.join(","))) {
            const family = getComputedStyle(el).fontFamily.toLowerCase()
            if (family.includes("mono")) {
              found.push(
                `${el.tagName.toLowerCase()} "${
                  (el.textContent ?? "").trim().slice(0, 40)
                }": ${family}`,
              )
            }
          }
          return found
        })
        assertEquals(
          offenders,
          [],
          `${path} must render no heading/nav/button in a monospace font`,
        )
      }
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("the accent colour is a background only on Book buttons in the page body, never in navigation (#184, #529)", async () => {
  const site = await startSite({
    env: { SCHEDULE_URL: PLACEHOLDER_SCHEDULE_URL },
  })
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page: Page = await newPage(browser)
    try {
      for (const path of PAGES) {
        await page.goto(`${site.origin}${path}`, {
          waitUntil: "networkidle",
        })
        const offenders = await page.evaluate(() => {
          // getComputedStyle resolves the --color-accent custom property to
          // its painted rgb() value, so the probe reads the token itself
          // rather than hardcoding the hex — a token edit can't silently
          // desync this test from assets/styles.css.
          const probe = document.createElement("div")
          probe.style.display = "none"
          probe.className = "bg-accent"
          document.body.appendChild(probe)
          const accentRgb = getComputedStyle(probe).backgroundColor
          probe.remove()

          const inkProbe = document.createElement("div")
          inkProbe.style.display = "none"
          inkProbe.className = "text-ink"
          document.body.appendChild(inkProbe)
          const inkAccentTextRgb = getComputedStyle(inkProbe).color
          inkProbe.remove()

          const found: string[] = []
          for (const el of document.querySelectorAll("*")) {
            const bg = getComputedStyle(el).backgroundColor
            if (bg !== accentRgb) continue
            // The only allowed use: an element `components/Button.tsx`,
            // `components/BookCallLink.tsx` or another hand-marked primary
            // Book action stamped
            // with `data-primary-book` — never guessed from text content
            // ("book" appears in plenty of non-CTA copy) or element shape.
            const isPrimaryBook = el.hasAttribute("data-primary-book")
            // Navigation never carries the accent (#529): the rail, its
            // phone tab bar and More sheet, and the phone header. The tab
            // bar and the sheet are hidden at this width, but their computed
            // background still tells.
            const inNav = el.closest(
              'nav, aside[data-e2e="rail-shell-column"], [data-e2e="rail-shell-dock"], dialog[data-e2e="rail-shell-dialog"], main > header',
            )
            if (inNav) {
              found.push(
                `${el.tagName.toLowerCase()}.${
                  Array.from(el.classList).join(".")
                } in navigation`,
              )
              continue
            }
            if (!isPrimaryBook) {
              found.push(
                `${el.tagName.toLowerCase()}.${
                  Array.from(el.classList).join(".")
                }`,
              )
              continue
            }
            // The marked element must actually have Ink text — the other
            // half of "Ink text on Accent" that a bg-only check can't see.
            const inkRgb = getComputedStyle(el).color
            if (inkRgb !== inkAccentTextRgb) {
              found.push(
                `${el.tagName.toLowerCase()}[data-primary-book] has non-Ink text: ${inkRgb}`,
              )
            }
          }
          return found
        })
        assertEquals(
          offenders,
          [],
          `${path} must paint the accent background only on a body Book button, found: ${
            offenders.join(", ")
          }`,
        )
      }
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("Literata and Geist load from self with no CSP violation (#184, #656)", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page: Page = await newPage(browser)
    const violations: string[] = []
    page.on("console", (msg) => {
      if (msg.type() === "error" && msg.text().includes("Content Security")) {
        violations.push(msg.text())
      }
    })
    try {
      await page.goto(site.origin, { waitUntil: "networkidle" })
      // The home page's H1 (Literata 600) and body text (Geist 400) use
      // both families in their actual rendered text, which is what triggers
      // the browser to load them — document.fonts.ready only waits for
      // *triggered* loads to settle, it doesn't force an unused @font-face
      // declaration to load. A @font-face rule is registered in
      // `document.fonts` the moment the stylesheet parses, regardless of
      // whether the file behind it ever loads successfully — so checking
      // for family names alone (the previous version of this test) passes
      // even when the actual file 404s. `status` is the only field that
      // tells the two apart: it starts "unloaded", and only becomes
      // "loaded" after the browser actually fetched and parsed the file, or
      // "error" if that failed.
      await page.evaluate(async () => {
        await document.fonts.ready
      })
      const faces = await page.evaluate(() => {
        // deno-lint-ignore no-explicit-any
        return [...(document.fonts as any)].map((f: FontFace) => ({
          family: f.family,
          weight: f.weight,
          style: f.style,
          status: f.status,
        }))
      })
      const literata600 = faces.find((f) =>
        f.family.includes("Literata") && f.style === "normal" &&
        (f.weight === "600" || f.weight === "600 600")
      )
      // Exactly "Geist", not "Geist Mono" or a "Geist Fallback" face.
      const geist400 = faces.find((f) =>
        f.family.replaceAll('"', "") === "Geist" && f.style === "normal" &&
        (f.weight === "400" || f.weight === "400 400" ||
          f.weight === "normal")
      )
      assert(
        literata600,
        `no Literata 600 normal face registered, got: ${JSON.stringify(faces)}`,
      )
      assert(
        geist400,
        `no Geist 400 normal face registered, got: ${JSON.stringify(faces)}`,
      )
      assertEquals(
        literata600.status,
        "loaded",
        `Literata 600 must actually load (status "loaded"), got "${literata600.status}"`,
      )
      assertEquals(
        geist400.status,
        "loaded",
        `Geist 400 must actually load (status "loaded"), got "${geist400.status}"`,
      )

      // Every font request must be same-origin: font-src 'self' in
      // lib/csp.ts allows nothing else, and a font pulled from a CDN would
      // both violate that policy and defeat the point of self-hosting.
      const requests = await page.evaluate(() =>
        performance.getEntriesByType("resource")
          .map((r) => (r as PerformanceResourceTiming).name)
          .filter((n) => n.includes(".woff"))
      )
      assert(
        requests.length > 0,
        "the home page must request at least one font file",
      )
      for (const url of requests) {
        assert(
          new URL(url).origin === site.origin,
          `font request must be same-origin, got ${url}`,
        )
      }

      assertEquals(
        violations,
        [],
        "loading the fonts must not trigger a CSP violation",
      )
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

/** The project gallery's counter row: the counter plus Previous and Next. */
const GALLERY_NAV_ROW = "div:has(> [data-gallery-counter])"
const GALLERY_NAV_BUTTONS = `${GALLERY_NAV_ROW} > button`

/** The painted value of a site colour token, read through a hidden probe. */
function tokenColour(page: Page, className: string): Promise<string> {
  return page.evaluate((name) => {
    const probe = document.createElement("div")
    probe.style.display = "none"
    probe.className = name
    document.body.appendChild(probe)
    const colour = getComputedStyle(probe).backgroundColor
    probe.remove()
    return colour
  }, className)
}

// The strip renders the library's `navigationVariant="ghost"` (preact-components#571): the
// site's secondary look, a transparent button inside a Rule strong border,
// instead of the `outline` variant's Paper fill. Hover still fills it.
Deno.test("the project gallery's Previous and Next are transparent inside a Rule strong border and fill on hover (preact-components#571)", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page: Page = await newPage(browser, {
      viewport: { width: 390, height: 844 },
    })
    try {
      await page.goto(`${site.origin}/work/microwork`, {
        waitUntil: "networkidle",
      })
      const buttons = page.locator(GALLERY_NAV_BUTTONS)
      await buttons.first().waitFor({ state: "visible" })
      const ruleStrong = await tokenColour(page, "bg-rule-strong")
      const lamp = await tokenColour(page, "bg-lamp")
      const look = await buttons.evaluateAll((list) =>
        list.map((el) => {
          const style = getComputedStyle(el)
          return {
            background: style.backgroundColor,
            border:
              `${style.borderTopWidth} ${style.borderTopStyle} ${style.borderTopColor}`,
          }
        })
      )
      assertEquals(
        look,
        [0, 1].map(() => ({
          background: "rgba(0, 0, 0, 0)",
          border: `1px solid ${ruleStrong}`,
        })),
      )

      // Next is enabled at the first slide; the pointer over it fills it Lamp.
      const next = page.locator(
        `${GALLERY_NAV_BUTTONS}[aria-label="Next screenshot"]`,
      )
      await next.hover()
      await page.waitForFunction(
        ([selector, colour]) => {
          const el = document.querySelector(selector)
          return el !== null && getComputedStyle(el).backgroundColor === colour
        },
        [`${GALLERY_NAV_BUTTONS}[aria-label="Next screenshot"]`, lamp],
        { timeout: 2_000 },
      )
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

// assets/styles.css reserves the row's 40px (the buttons' height) from first
// paint, so the buttons the strip adds after hydration move nothing below
// it. Checked without JavaScript (the server render: no buttons) and after
// hydration, at both widths.
Deno.test("the project gallery's counter row is 40px tall with and without Previous and Next", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const seen: string[] = []
    for (const width of [390, 1440]) {
      for (const javaScriptEnabled of [false, true]) {
        const page: Page = await newPage(browser, {
          viewport: { width, height: 900 },
          javaScriptEnabled,
        })
        try {
          await page.goto(`${site.origin}/work/microwork`, {
            waitUntil: "networkidle",
          })
          if (javaScriptEnabled && width === 390) {
            await page.locator(GALLERY_NAV_BUTTONS).first().waitFor({
              state: "visible",
            })
          }
          const row = await page.locator(GALLERY_NAV_ROW).evaluate((el) => ({
            height: el.getBoundingClientRect().height,
            buttons: el.querySelectorAll(":scope > button").length,
          }))
          const label = `${width}px, JS ${javaScriptEnabled ? "on" : "off"}`
          seen.push(`${label}: ${row.buttons} buttons`)
          assertEquals(row.height, 40, `${label}: ${JSON.stringify(row)}`)
        } finally {
          await page.close()
        }
      }
    }
    // Both cases this test is named after must have happened.
    assert(seen.some((s) => s.endsWith(": 0 buttons")), seen.join("; "))
    assert(seen.some((s) => s.endsWith(": 2 buttons")), seen.join("; "))
  } finally {
    await browser?.close()
    await site.stop()
  }
})

/** Pages outside the sitemap that the accent scan also visits: the payment
 * page, a not-found URL, and the two mailing-list pages (opened without a
 * token, so they render their "this link is not valid" state). */
const ACCENT_EXTRA_PAGES = [
  "/pay",
  "/no-such-page",
  "/unsubscribe",
  "/subscribe/confirm",
]

/**
 * Runs in the page. Lists what paints the accent (or its hover shade) inside
 * `root` anywhere but its background: text, a border side that has a width,
 * an outline that has a width, an underline, a focus ring (a box shadow) or
 * an SVG fill or stroke. Elements inside `[data-primary-book]` are skipped,
 * and so are elements that are not rendered. The two colours are read from
 * the `--color-accent` tokens through a probe, so a token edit cannot desync
 * this from `assets/styles.css`.
 */
function accentPaint(root: Element): string[] {
  const probe = document.createElement("div")
  probe.style.display = "none"
  document.body.appendChild(probe)
  const accents = ["--color-accent", "--color-accent-hover"].map((token) => {
    probe.style.color = `var(${token})`
    return getComputedStyle(probe).color
  })
  probe.remove()
  const isAccent = (colour: string) => accents.includes(colour)

  const found: string[] = []
  for (const el of [root, ...root.querySelectorAll("*")]) {
    if (el.closest("[data-primary-book]")) continue
    if (el.getClientRects().length === 0) continue
    const style = getComputedStyle(el)
    const painted: string[] = []
    // An inherited text colour is reported once, on the element that sets it.
    const parent = el.parentElement
    if (
      isAccent(style.color) &&
      !(parent && isAccent(getComputedStyle(parent).color))
    ) {
      painted.push("text")
    }
    for (const side of ["Top", "Right", "Bottom", "Left"] as const) {
      if (
        parseFloat(style[`border${side}Width`]) > 0 &&
        isAccent(style[`border${side}Color`])
      ) {
        painted.push(`border-${side.toLowerCase()}`)
      }
    }
    if (parseFloat(style.outlineWidth) > 0 && style.outlineStyle !== "none") {
      if (isAccent(style.outlineColor)) painted.push("outline")
    }
    if (
      style.textDecorationLine !== "none" &&
      isAccent(style.textDecorationColor) && !isAccent(style.color)
    ) {
      painted.push("underline")
    }
    if (accents.some((accent) => style.boxShadow.includes(accent))) {
      painted.push("ring")
    }
    if (el instanceof SVGElement) {
      if (isAccent(style.fill)) painted.push("fill")
      if (isAccent(style.stroke)) painted.push("stroke")
    }
    if (painted.length > 0) {
      const classes = Array.from(el.classList).join(".")
      const text = (el.textContent ?? "").trim().replace(/\s+/g, " ").slice(
        0,
        30,
      )
      found.push(
        `${el.tagName.toLowerCase()}${classes && "." + classes} "${text}": ${
          painted.join(", ")
        }`,
      )
    }
  }
  return found
}

Deno.test("nothing outside the Book action paints the accent as text, border, underline or icon colour on any sitemap page (#365)", async () => {
  const site = await startSite({
    env: { SCHEDULE_URL: PLACEHOLDER_SCHEDULE_URL },
  })
  let browser: Browser | undefined
  try {
    const sitemap = await site.html("/sitemap.xml")
    const paths = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => {
      const url = new URL(m[1])
      return url.pathname + url.search
    })
    assert(paths.length > 20, `the sitemap lists ${paths.length} pages`)
    assert(paths.includes("/"), "the sitemap lists the home page")

    browser = await launchChromium()
    // A phone-only rule (a `max-width` query) paints only at 390px.
    for (
      const viewport of [
        { width: 390, height: 844 },
        { width: 1440, height: 900 },
      ]
    ) {
      const page: Page = await newPage(browser, { viewport })
      try {
        const offenders: string[] = []
        let bookActions = 0
        for (const path of [...paths, ...ACCENT_EXTRA_PAGES]) {
          await page.goto(`${site.origin}${path}`, { waitUntil: "load" })
          const found = await page.locator("body").evaluate(accentPaint)
          offenders.push(...found.map((line) => `${path}: ${line}`))
          bookActions += await page.locator("[data-primary-book]").count()
        }
        // The scan skips the Book action, so prove it was there to skip.
        assert(
          bookActions > 0,
          `no page rendered a [data-primary-book] action at ${viewport.width}px`,
        )
        assertEquals(
          offenders,
          [],
          `the accent is painted outside the Book action at ${viewport.width}px:\n${
            offenders.join("\n")
          }`,
        )
      } finally {
        await page.close()
      }
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

/** A sample element per kind of link or control, with the states to check. */
const ACCENT_STATE_SAMPLES: {
  name: string
  path: string
  selector: string
  states: ("hover" | "focus")[]
  /** Opens the phone More sheet first: its rows are drawn only inside it. */
  inSheet?: boolean
}[] = [
  {
    name: "review attribution link",
    path: "/",
    selector: "[data-review-source] a",
    states: ["hover", "focus"],
  },
  {
    name: "tool page link",
    path: "/tools/mig",
    selector: 'main a[href^="https://github.com/"]',
    states: ["hover", "focus"],
  },
  {
    name: "tool card title",
    path: "/tools",
    selector: "main h3 a",
    states: ["hover", "focus"],
  },
  {
    name: "client work title",
    path: "/work",
    selector: "main h3 a",
    states: ["hover", "focus"],
  },
  {
    name: "post prose link",
    path: "/blog/ship-it-today",
    selector: ".blog-content p a",
    states: ["hover", "focus"],
  },
  {
    name: "brief form field",
    path: "/",
    selector: "form textarea",
    states: ["focus"],
  },
  {
    name: "newsletter field",
    path: "/blog",
    selector: 'input[type="email"]',
    states: ["focus"],
  },
  {
    name: "nav item",
    path: "/",
    selector: "nav a[data-nav-link]:visible",
    states: ["hover", "focus"],
  },
  {
    name: "nav portrait",
    path: "/blog",
    selector: '[data-e2e="rail-shell-top"] a[data-e2e="rail-shell-entry"]',
    states: ["hover", "focus"],
  },
  {
    name: "More sheet row",
    path: "/blog",
    selector: '[data-e2e="rail-shell-dialog"] a[data-e2e="rail-shell-entry"]',
    states: ["hover", "focus"],
    inSheet: true,
  },
  {
    name: "secondary button",
    path: "/",
    selector: "main a.rounded-lg\\!:not([data-primary-book])",
    states: ["hover", "focus"],
  },
]

Deno.test("a link, a form field and a secondary button show no accent while hovered or focused (#365)", async () => {
  const site = await startSite({
    env: { SCHEDULE_URL: PLACEHOLDER_SCHEDULE_URL },
  })
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page: Page = await newPage(browser, {
      viewport: { width: 1440, height: 900 },
    })
    try {
      const offenders: string[] = []
      let path = ""
      for (const sample of ACCENT_STATE_SAMPLES) {
        if (sample.path !== path) {
          path = sample.path
          await page.goto(`${site.origin}${path}`, {
            waitUntil: "networkidle",
          })
          // A colour transition would be read half-way; draw states at once.
          await page.addStyleTag({
            content: "*, *::before, *::after { transition: none !important; }",
          })
        }
        if (sample.inSheet) {
          // The sheet's More button is phone-only; open its dialog directly.
          await page.locator('[data-e2e="rail-shell-dialog"]').evaluate((el) =>
            (el as HTMLDialogElement).showModal()
          )
        }
        const target = page.locator(sample.selector).first()
        await target.waitFor({ state: "visible", timeout: WAIT_MS })
        for (const state of sample.states) {
          if (state === "hover") {
            await target.hover()
          } else {
            // Tab away and back, so the focus is a keyboard focus and
            // `:focus-visible` rules apply to links and buttons too.
            await target.focus()
            await page.keyboard.press("Tab")
            await page.keyboard.press("Shift+Tab")
          }
          const pseudo = state === "hover" ? ":hover" : ":focus-visible"
          assert(
            await target.evaluate((el, p) => el.matches(p), pseudo),
            `${sample.name} on ${path} is not in its ${state} state`,
          )
          const found = await target.evaluate(accentPaint)
          offenders.push(
            ...found.map((line) =>
              `${sample.name}, ${state}, ${path}: ${line}`
            ),
          )
          await page.mouse.move(0, 0)
        }
      }
      assertEquals(offenders, [], offenders.join("\n"))
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

/** Every `.ts`/`.tsx` file under a directory that is not a test. */
async function sourceFiles(dir: URL): Promise<URL[]> {
  const files: URL[] = []
  for await (const entry of Deno.readDir(dir)) {
    const url = new URL(entry.name + (entry.isDirectory ? "/" : ""), dir)
    if (entry.isDirectory) files.push(...await sourceFiles(url))
    else if (/\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) {
      files.push(url)
    }
  }
  return files
}

Deno.test("no class in routes, components or islands uses the accent except as a background (#365)", async () => {
  const offenders: string[] = []
  let scanned = 0
  for (const dir of ["routes/", "components/", "islands/"]) {
    for (
      const file of await sourceFiles(new URL(`../${dir}`, import.meta.url))
    ) {
      scanned++
      const text = await Deno.readTextFile(file)
      // A Tailwind class, with any variants, whose colour is an accent token.
      const classes = text.matchAll(
        /(?<=^|[\s"'`])(?:[\w\-\[\]&>*]+:)*([a-z]+)-accent(?:-hover|-foreground|-\d+)?(?:\/\d+)?(?=$|[\s"'`])/gm,
      )
      for (const match of classes) {
        if (match[1] === "bg") continue
        offenders.push(
          `${file.pathname.split(`/${dir}`)[1]} in ${dir}: ${match[0]}`,
        )
      }
    }
  }
  assert(scanned > 50, `only ${scanned} source files were scanned`)
  assertEquals(offenders, [], offenders.join("\n"))
})

/** What `accentStateRules` found in the page's style sheets. */
interface AccentStateRules {
  /** One line per offending declaration: sheet, selector, property, value. */
  offenders: string[]
  /** Style rules whose selector holds a hover, focus or active state. */
  stateRules: number
  /** Style sheets walked. */
  sheets: number
}

/**
 * Runs in the page. Walks every style rule of every sheet in the document,
 * through grouping rules (`@media`, `@layer`, `@supports`) and CSS nesting,
 * resolving a nested selector against its parent so `&:hover` reads as the
 * full selector. Lists each declaration of a rule whose selector holds
 * `:hover`, `:focus`, `:focus-visible`, `:focus-within` or `:active` that sets
 * anything but a background to the accent: a value naming one of the four
 * accent tokens, a value that resolves to an accent colour, or a colour
 * written inside a longer value (a hex in `--tw-ring-shadow`). The colours
 * are read from the tokens through a probe, as `accentPaint` does.
 *
 * A value with `var()` is also resolved inside the first 20 elements the rule
 * matches with its state stripped, so a variable an ancestor sets to the
 * accent is caught. That covers only the elements on the page the scan runs
 * on: an ancestor that exists on another page only is not seen.
 */
function accentStateRules(): AccentStateRules {
  const probe = document.createElement("div")
  document.body.appendChild(probe)
  /** The computed value `value` gives `property` (a colour, for a custom
   * property) on the probe, which sits inside `host` so it inherits that
   * element's custom properties. */
  const resolve = (
    property: string,
    value: string,
    host: Element = document.body,
  ) => {
    const target = property.startsWith("--") ? "color" : property
    if (probe.parentNode !== host) host.appendChild(probe)
    probe.removeAttribute("style")
    probe.style.display = "none"
    probe.style.setProperty(target, value)
    return getComputedStyle(probe).getPropertyValue(target)
  }
  const accents = ["--color-accent", "--color-accent-hover"].map((token) =>
    resolve("color", `var(${token})`)
  )
  // `-foreground`, `-50` and `-100` are other colours, so they do not match.
  const accentToken = /--color-accent(?:-hover|-900|-800)?(?![\w-])/
  const state = /:(?:hover|focus|focus-visible|focus-within|active)(?![\w-])/
  const stateAll = new RegExp(state, "g")
  const colourToken =
    /#[\da-f]{3,8}(?![\w-])|\b(?:rgba?|hsla?|oklch|oklab|lab|lch|color)\([^()]*\)/gi
  /** How many elements a rule's selector is resolved on at most. */
  const MATCHES = 20
  const root = getComputedStyle(document.documentElement)
  /** `value` without the fallback of each `var()` whose property the root
   * sets, since that fallback is never painted: the library's focus ring is
   * `var(--color-ring, var(--color-accent-900))` and the site sets the ring
   * to Parchment. */
  const painted = (value: string) => {
    let out = ""
    let i = 0
    while (i < value.length) {
      const head = /^var\(\s*(--[\w-]+)\s*,/.exec(value.slice(i))
      if (!head || root.getPropertyValue(head[1]) === "") {
        out += value[i++]
        continue
      }
      let depth = 1
      i += head[0].length
      while (i < value.length && depth > 0) {
        if (value[i] === "(") depth++
        else if (value[i] === ")") depth--
        i++
      }
      out += `var(${head[1]})`
    }
    return out
  }

  const result: AccentStateRules = { offenders: [], stateRules: 0, sheets: 0 }
  const check = (
    sheet: string,
    selector: string,
    style: CSSStyleDeclaration,
  ) => {
    if (!state.test(selector)) return
    result.stateRules++
    // Longhands set through a shorthand holding `var()` read as empty, so
    // walk the declarations as written.
    for (const declaration of style.cssText.split(/;(?![^(]*\))/)) {
      const colon = declaration.indexOf(":")
      if (colon < 0) continue
      const property = declaration.slice(0, colon).trim()
      const value = declaration.slice(colon + 1).replace(/!important/, "")
        .trim()
      if (/^(?:background|--tw-gradient)/.test(property)) continue
      const isAccent = (resolved: string) =>
        accents.some((accent) => resolved.includes(accent))
      // A colour written in the value of a custom property (a ring shadow)
      // or a shadow is not a valid colour as a whole, so resolve each one.
      const literals = value.match(colourToken) ?? []
      // `var()` reads the element's own custom properties, which an ancestor
      // may set to the accent: resolve there, on the first few matches.
      let matched: Element[] = []
      if (value.includes("var(")) {
        try {
          // Never the probe itself, nor `<head>` and the sheets inside it.
          matched = [
            ...document.body.querySelectorAll(
              selector.replaceAll(stateAll, ""),
            ),
          ].filter((el) => el !== probe).slice(0, MATCHES)
        } catch {
          // Empty or invalid once the state is stripped: the body probe only.
        }
      }
      if (
        accentToken.test(painted(value)) ||
        isAccent(resolve(property, value)) ||
        literals.some((literal) => isAccent(resolve("color", literal))) ||
        matched.some((el) => isAccent(resolve(property, value, el)))
      ) {
        result.offenders.push(`${sheet}: ${selector} { ${property}: ${value} }`)
      }
    }
  }
  const walk = (sheet: string, rules: CSSRuleList, parent: string) => {
    for (const rule of rules) {
      if (rule instanceof CSSStyleRule) {
        const selector = !parent
          ? rule.selectorText
          : rule.selectorText.includes("&")
          ? rule.selectorText.replaceAll("&", `:is(${parent})`)
          : `:is(${parent}) ${rule.selectorText}`
        check(sheet, selector, rule.style)
        walk(sheet, rule.cssRules, selector)
      } else if ("style" in rule && parent) {
        // Declarations nested in a style rule after a nested rule.
        check(sheet, parent, (rule as CSSStyleRule).style)
      } else if ("cssRules" in rule) {
        walk(sheet, (rule as CSSGroupingRule).cssRules, parent)
      }
    }
  }
  for (const sheet of document.styleSheets) {
    const owner = sheet.ownerNode as HTMLElement | null
    const name = sheet.href
      ? new URL(sheet.href).pathname
      : owner?.dataset.sheet ?? "inline <style> on the page"
    result.sheets++
    walk(name, sheet.cssRules, "")
  }
  probe.remove()
  return result
}

Deno.test("no hover, focus or active rule in any style sheet paints the accent except as a background (#365)", async () => {
  const site = await startSite({
    env: { SCHEDULE_URL: PLACEHOLDER_SCHEDULE_URL },
  })
  let browser: Browser | undefined
  try {
    // Every page links the same bundle, but an island imports its own sheet
    // (the palette demo) and some tool pages inline a `<style>` of their own,
    // so collect each distinct sheet: every built one, and every inline one.
    const built: string[] = []
    for await (
      const entry of Deno.readDir(
        new URL("../_fresh/client/assets/", import.meta.url),
      )
    ) {
      if (entry.name.endsWith(".css")) built.push(`/assets/${entry.name}`)
    }
    assert(built.length > 0, "no built .css file under _fresh/client/assets")
    const sitemap = await site.html("/sitemap.xml")
    const inline = new Map<string, string>()
    const pages = [
      ...[...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) =>
        [new URL(match[1]).pathname, 200] as const
      ),
      // Not in the sitemap, and not all a 200: assert the status each gives.
      ...ACCENT_EXTRA_PAGES.map((path) =>
        [
          path,
          path === "/no-such-page" ? 404 : path === "/pay" ? 200 : 400,
        ] as const
      ),
    ]
    for (const [path, status] of pages) {
      const res = await site.get(path)
      assertEquals(res.status, status, `GET ${path}`)
      const html = await res.text()
      for (const style of html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)) {
        if (!inline.has(style[1])) inline.set(style[1], path)
      }
      for (
        const link of html.matchAll(/<link rel="stylesheet" href="([^"?]+)/g)
      ) {
        assert(
          built.includes(link[1]),
          `${path} links ${link[1]}, which is not a built sheet`,
        )
      }
    }

    browser = await launchChromium()
    const page: Page = await newPage(browser, {
      viewport: { width: 1440, height: 900 },
    })
    try {
      await page.goto(`${site.origin}/`, { waitUntil: "load" })
      // The search dialog's sheet arrives after hydration; read too early, it
      // would be added below and then counted twice.
      await page.waitForFunction(() =>
        Array.from(document.styleSheets).some((sheet) =>
          sheet.href?.includes("/palette-demo-")
        )
      )
      const loaded = await page.evaluate(() =>
        Array.from(
          document.styleSheets,
          (sheet) =>
            sheet.href
              ? new URL(sheet.href).pathname
              : sheet.ownerNode?.textContent ?? "",
        )
      )
      for (const url of built) {
        if (!loaded.includes(url)) await page.addStyleTag({ url })
      }
      for (const [content, path] of inline) {
        if (loaded.includes(content)) continue
        const tag = await page.addStyleTag({ content })
        await tag.evaluate(
          (el, name) => (el as HTMLElement).dataset.sheet = name,
          `inline <style> on ${path}`,
        )
      }
      const found = await page.evaluate(accentStateRules)
      assertEquals(
        found.sheets,
        new Set([...built, ...inline.keys()]).size,
        "a built or inline sheet was not walked",
      )
      // The site has hover and focus rules, so a walk that finds none is
      // broken, not clean.
      assert(found.stateRules > 50, `only ${found.stateRules} state rules`)
      assertEquals(
        found.offenders,
        [],
        `a hover, focus or active rule paints the accent outside a background; paint it only in Book's background:\n${
          found.offenders.join("\n")
        }`,
      )
    } finally {
      await page.close()
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("accentStateRules catches an accent a state rule paints in a custom property or through an ancestor, and nothing else (#830)", async () => {
  const link = `<a href="#">x</a>`
  const band = `<div class="band">${link}</div>`
  const override = `:root{--x:#123456}.band{--x:var(--color-accent)}` +
    `.band a:hover{color:var(--x)}`
  const cases: [string, string, string, boolean][] = [
    [
      "a variable naming the accent",
      `a:hover{color:var(--color-accent)}`,
      link,
      true,
    ],
    [
      "a hex in a custom property",
      `a:hover{--tw-ring-shadow:0 0 0 2px #f97316}`,
      link,
      true,
    ],
    [
      "an rgb() in a focus shadow",
      `a:focus-visible{box-shadow:0 0 0 2px rgb(249 115 22)}`,
      link,
      true,
    ],
    [
      "another hex in a custom property",
      `a:hover{--tw-ring-shadow:0 0 0 2px #123456}`,
      link,
      false,
    ],
    ["the accent as a background", `a:hover{background:#f97316}`, link, false],
    [
      "a custom property with no state",
      `a{--tw-ring-shadow:0 0 0 2px #f97316}`,
      link,
      false,
    ],
    ["an ancestor overriding the variable", override, band, true],
    ["the same rules with no such ancestor", override, link, false],
    [
      "a selector that is empty once stripped",
      `:hover{color:var(--x)}`,
      link,
      false,
    ],
    ["a selector the probe matches", `div:hover{color:var(--x)}`, link, false],
  ]
  const browser = await launchChromium()
  try {
    const page = await newPage(browser)
    try {
      for (const [name, css, body, caught] of cases) {
        await page.setContent(
          `<style>:root{--color-accent:#f97316;--color-accent-hover:#fb923c}` +
            `${css}</style>${body}`,
        )
        const { offenders } = await page.evaluate(accentStateRules)
        assertEquals(offenders.length > 0, caught, `${name}: ${offenders}`)
      }
    } finally {
      await page.close()
    }
  } finally {
    await browser.close()
  }
})

/** The tops and bottoms of the SaaS MVP page's first screen, in CSS pixels. */
function firstScreen(page: Page): Promise<Record<string, number[]>> {
  return page.evaluate(() => {
    const box = (selector: string) => {
      const r = document.querySelector(selector)!.getBoundingClientRect()
      return [Math.round(r.top), Math.round(r.bottom)]
    }
    return {
      h1: box("h1"),
      lead: box("[data-service-lead]"),
      card: box("[data-service-card]"),
      book: box("[data-service-card] [data-primary-book]"),
    }
  })
}

Deno.test("the SaaS MVP card's Book sits above the phone tab bar at 390 × 844 (#501)", async () => {
  const site = await startSite({
    env: { SCHEDULE_URL: PLACEHOLDER_SCHEDULE_URL },
  })
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser, {
      viewport: { width: 390, height: 844 },
    })
    await page.goto(`${site.origin}/catalog/zero-to-production-saas-mvp`, {
      waitUntil: "networkidle",
    })
    await page.evaluate(() => document.fonts.ready)
    const { book, barTop } = await page.evaluate(() => ({
      book: document.querySelector("[data-service-card] [data-primary-book]")!
        .getBoundingClientRect().bottom,
      barTop: document.querySelector('[data-e2e="rail-shell-tabbar"]')!
        .getBoundingClientRect().top,
    }))
    assert(
      book <= barTop,
      `Book ends at ${book}px, the tab bar starts at ${barTop}px`,
    )
  } finally {
    await browser?.close()
    await site.stop()
  }
})

// Lighthouse's phone is 412px wide; 390px is the site's own phone check.
for (const width of [390, 412]) {
  Deno.test(`the SaaS MVP page's first screen stays put when the web fonts arrive, at ${width}px (#501)`, async () => {
    const site = await startSite({
      env: { SCHEDULE_URL: PLACEHOLDER_SCHEDULE_URL },
    })
    let browser: Browser | undefined
    try {
      browser = await launchChromium()
      const shots: Record<string, number[]>[] = []
      for (const blockFonts of [true, false]) {
        const page = await newPage(browser, {
          viewport: { width, height: 844 },
        })
        if (blockFonts) await page.route(/\.woff2$/, (r) => r.abort())
        await page.goto(`${site.origin}/catalog/zero-to-production-saas-mvp`, {
          waitUntil: "networkidle",
        })
        await page.evaluate(() => document.fonts.ready)
        if (blockFonts) {
          // Fail loudly when no measured fallback face resolves here, so the
          // comparison below never passes on plain serif or on DejaVu Serif,
          // whose face reuses Georgia's numbers.
          const used = await page.evaluate(() =>
            [...document.fonts].filter((f) => f.status === "loaded")
              .map((f) => f.family)
          )
          assert(
            used.some((f) =>
              f.startsWith("Literata Fallback") &&
              f !== "Literata Fallback DejaVu"
            ),
            `no Literata fallback face resolved (needs Georgia, Times New Roman, Liberation Serif or Noto Serif): ${used}`,
          )
        }
        shots.push(await firstScreen(page))
        await page.close()
      }
      assertEquals(shots[0], shots[1], "fallback first, web fonts second")
    } finally {
      await browser?.close()
      await site.stop()
    }
  })
}

/** The focus ring properties of the focused element, read after a Tab. */
function focusRing(el: Element): string[] {
  const s = getComputedStyle(el)
  return [s.outlineStyle, s.outlineWidth, s.outlineColor, s.outlineOffset]
}

// #645: the newsletter heading names the form, so it sits right above it.
for (const width of [390, 1440]) {
  Deno.test(`a post's band shows the author, then the newsletter heading right above the email field, at ${width}px (#645)`, async () => {
    const site = await startSite()
    let browser: Browser | undefined
    try {
      browser = await launchChromium()
      const page = await newPage(browser, { viewport: { width, height: 900 } })
      await page.goto(`${site.origin}/blog/ship-it-today`, {
        waitUntil: "networkidle",
      })
      await page.evaluate(() => document.fonts.ready)
      const box = await page.evaluate(() => {
        const band = document.querySelector("[data-closing-band]")!
        const rect = (sel: string) =>
          band.querySelector(sel)!.getBoundingClientRect()
        return {
          author: rect("[data-author-box]").bottom,
          headingTop: rect("h2").top,
          headingBottom: rect("h2").bottom,
          ask: rect("[data-newsletter-ask]").top,
          field: rect('input[type="email"]').top,
        }
      })
      assert(
        box.author <= box.headingTop,
        `the author ends at ${box.author}px, the heading starts at ${box.headingTop}px`,
      )
      assert(
        box.headingBottom <= box.ask && box.ask <= box.field,
        `heading ends ${box.headingBottom}px, ask starts ${box.ask}px, field ${box.field}px`,
      )
    } finally {
      await browser?.close()
      await site.stop()
    }
  })
}

Deno.test("a post's email field and Subscribe show the same 2px Parchment focus ring (#645)", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser, {
      viewport: { width: 1440, height: 900 },
    })
    await page.goto(`${site.origin}/blog/ship-it-today`, {
      waitUntil: "networkidle",
    })
    const field = page.locator('[data-closing-band] input[type="email"]')
    const button = page.locator('[data-closing-band] button[type="submit"]')
    // Tab from the field to Subscribe and back, so both are keyboard focus.
    const boxShadowRing = (el: Element): [string, string] => {
      const s = getComputedStyle(el)
      return [s.outlineStyle, s.boxShadow]
    }
    await field.focus()
    await page.keyboard.press("Tab")
    assert(await button.evaluate((el) => el.matches(":focus-visible")))
    const buttonRing = await button.evaluate(boxShadowRing)
    await page.keyboard.press("Shift+Tab")
    assert(await field.evaluate((el) => el.matches(":focus-visible")))
    const fieldRing = await field.evaluate((el) => {
      const s = getComputedStyle(el)
      return [s.outlineStyle, s.outlineWidth, s.outlineOffset, s.outlineColor]
    })
    // The library draws Button's ring as a shadow: 2px Ink offset, 2px
    // Parchment ring outside it (4px spread). A field's is an outline of the
    // same size, offset and colour.
    assertEquals(buttonRing[0], "none")
    assertStringIncludes(buttonRing[1], "rgb(21, 18, 15) 0px 0px 0px 2px")
    assertStringIncludes(buttonRing[1], "rgb(239, 235, 226) 0px 0px 0px 4px")
    assertEquals(fieldRing, ["solid", "2px", "2px", "rgb(239, 235, 226)"])
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("the page asks for dark native controls and drops transitions under reduced motion (#657)", async () => {
  const site = await startSite({
    env: { SCHEDULE_URL: PLACEHOLDER_SCHEDULE_URL },
  })
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser, { reducedMotion: "no-preference" })
    await page.goto(`${site.origin}/`, { waitUntil: "load" })
    const scheme = await page.evaluate(() =>
      getComputedStyle(document.documentElement).colorScheme
    )
    assertEquals(scheme, "dark")

    // The Book button's colour transition (the library's `transition-colors`)
    // has no `motion-reduce:` variant of its own, so only the site-wide rule
    // can shorten it. Elements that opt out themselves would prove nothing.
    const seconds = (duration: string) =>
      Math.max(
        ...duration.split(",").map((d) => {
          const v = parseFloat(d)
          return d.trim().endsWith("ms") ? v / 1000 : v
        }),
      )
    const duration = () =>
      page.locator("main [data-primary-book]").first().evaluate((el) =>
        getComputedStyle(el).transitionDuration
      )
    const before = await duration()
    assert(seconds(before) >= 0.1, `Book's transition was only ${before}`)

    await page.emulateMedia({ reducedMotion: "reduce" })
    const after = await duration()
    assert(
      seconds(after) <= 0.001,
      `under reduced motion the transition still lasts ${after}`,
    )
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("a link inside a post's text shows the site's 2px Parchment focus ring 1px off its text, not Chromium's own outline (#765, #768)", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser, {
      viewport: { width: 1440, height: 900 },
    })
    await page.goto(`${site.origin}/blog/deno-fmt-lint-ci-and-ai-agents`, {
      waitUntil: "load",
    })
    const link = page.locator(".blog-content p a").first()
    // Back and forth with the keyboard, so the focus is keyboard focus.
    await link.focus()
    await page.keyboard.press("Shift+Tab")
    await page.keyboard.press("Tab")
    assert(await link.evaluate((el) => el.matches(":focus-visible")))
    assertEquals(await link.evaluate(focusRing), [
      "solid",
      "2px",
      "rgb(239, 235, 226)",
      "1px",
    ])
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test('at 390px /about\'s "What it costs" link stays on one line, its arrow with its last word (#765, #768)', async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser, {
      viewport: { width: 390, height: 844 },
    })
    await page.goto(`${site.origin}/about`, { waitUntil: "load" })
    const { word, icon } = await page.locator("[data-costs-arrow]").evaluate(
      (el) => {
        const text = [...el.childNodes].find((n) =>
          n.nodeType === Node.TEXT_NODE && n.textContent?.trim()
        )
        const svg = el.querySelector("svg")
        if (!text || !svg) return { word: null, icon: null }
        const range = document.createRange()
        range.selectNodeContents(text)
        const rects = [...range.getClientRects()]
        const last = rects[rects.length - 1]
        const box = svg.getBoundingClientRect()
        return {
          word: { top: last.top, bottom: last.bottom },
          icon: { top: box.top, bottom: box.bottom },
        }
      },
    )
    assert(word && icon, "the costs word or its arrow is missing")
    assert(
      icon.top >= word.top - 1 && icon.bottom <= word.bottom + 1,
      `the arrow (${icon.top}–${icon.bottom}) is off the line of "costs" (${word.top}–${word.bottom})`,
    )
    // The whole link stays on one line, never breaking after "it" (#768).
    const lines = await page.locator("a:has([data-costs-arrow])").evaluate(
      (el) => new Set([...el.getClientRects()].map((r) => r.top)).size,
    )
    assertEquals(lines, 1, `"What it costs" spans ${lines} lines`)
  } finally {
    await browser?.close()
    await site.stop()
  }
})
