// Browser-driven guard for the two copy buttons: /pay's address buttons
// (`islands/CopyButton.tsx`) and a blog post's code-block Copy button
// (`islands/BlogImageEnhancer.tsx`). Both copy through `@spy4x/platform`'s
// `copyToClipboard`, which tries the async Clipboard API and falls back to a
// hidden textarea and `execCommand("copy")`. Each case replaces both browser
// paths with fakes and checks what a visitor reads afterwards.
import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import type { Browser, Page } from "playwright"
import { startSite } from "./harness.ts"
import {
  COPY_BUTTONS_READY,
  launchChromium,
  newPage,
  settleTransitions,
  WAIT_MS,
  waitUntilReady,
  watchProblems,
} from "./browser.ts"
import { blogArticles } from "../lib/data.ts"
import { EMAIL_ADDRESS } from "../lib/profiles.ts"

type Mode = "async-ok" | "legacy-ok" | "fails"

/** Installs fake clipboard paths before any page script runs and records what was copied. */
async function fakeClipboard(page: Page, mode: Mode) {
  await page.addInitScript((m: string) => {
    const w = globalThis as unknown as { __copied: string[] }
    w.__copied = []
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: m === "async-ok"
        ? { writeText: (t: string) => (w.__copied.push(t), Promise.resolve()) }
        : { writeText: () => Promise.reject(new Error("denied")) },
    })
    document.execCommand = (cmd: string) => {
      if (cmd !== "copy" || m !== "legacy-ok") return false
      const ta = document.querySelector("textarea")
      w.__copied.push(ta?.value ?? "")
      return true
    }
  }, mode)
}

/**
 * What shows each page's Copy button works (#671). /pay's buttons are
 * disabled until `CopyButton` hydrates; a post's code buttons stay `hidden`
 * until `BlogImageEnhancer` un-hides them and attaches their handler.
 */
const readyWhen = (path: string) =>
  path === "/pay"
    ? `button[aria-label="Copy EVM address"]:enabled`
    : ".blog-content [data-copy-code]"

/** Opens `path` with the `mode` fakes and runs `run` once its Copy buttons work. */
async function withPage(
  mode: Mode,
  path: string,
  run: (page: Page) => Promise<void>,
) {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    const page = await newPage(browser)
    await fakeClipboard(page, mode)
    const problems = watchProblems(page, site.origin)
    await page.goto(`${site.origin}${path}`, { waitUntil: "networkidle" })
    await waitUntilReady(page, readyWhen(path), problems)
    await run(page)
  } finally {
    await browser?.close()
    await site.stop()
  }
}

const copied = (page: Page) =>
  page.evaluate(() =>
    (globalThis as unknown as { __copied: string[] }).__copied
  )

/** The computed colour of a token class, resolved live so a token edit can't desync a check. */
const tokenColor = (page: Page, cls: string) =>
  page.evaluate((c) => {
    const span = document.createElement("span")
    span.className = c
    document.body.append(span)
    const color = getComputedStyle(span).color
    span.remove()
    return color
  }, cls)

/**
 * Whether a button's text `text` settles on `color`. Polled, because the
 * button's colour transition takes a moment to settle.
 */
const settlesOn = (page: Page, text: string, color: string) =>
  page.waitForFunction(
    ([t, c]) =>
      [...document.querySelectorAll("button, button *")].some((b) =>
        b.textContent?.trim() === t && getComputedStyle(b).color === c
      ),
    [text, color],
    { timeout: WAIT_MS },
  ).then(() => true, () => false)

/** /pay's first copy button, found by the name it keeps through every outcome. */
const evmButton = (page: Page) =>
  page.getByRole("button", { name: "Copy EVM address" })

/** What the page's status regions tell a screen reader now. */
const announced = async (page: Page) =>
  (await page.getByRole("status").allTextContents()).filter(Boolean)

Deno.test("the /pay copy button reads its label in Parchment, then Copied, seen and announced, after the clipboard takes the address", async () => {
  await withPage("async-ok", "/pay", async (page) => {
    const parchment = await tokenColor(page, "text-parchment")
    assert(
      await settlesOn(page, "Copy EVM address", parchment),
      "the idle button is not in Parchment",
    )
    await evmButton(page).click()
    assert(
      await settlesOn(page, "Copied", parchment),
      "the button does not read Copied in Parchment",
    )
    assertEquals(await announced(page), ["Copied"])
    assertEquals(await evmButton(page).count(), 1, "the button lost its name")
    const [text] = await copied(page)
    assert(/^0x[0-9a-fA-F]{40}$/.test(text), `copied ${text}`)
  })
})

Deno.test("the /pay copy button still copies through the textarea fallback when the clipboard API rejects", async () => {
  await withPage("legacy-ok", "/pay", async (page) => {
    await evmButton(page).click()
    await page.getByText("Copied", { exact: true }).first().waitFor({
      timeout: WAIT_MS,
    })
    assertEquals((await copied(page)).length, 1)
  })
})

Deno.test("the /pay copy button says Copy failed in Brick, seen and announced, when nothing could be copied", async () => {
  await withPage("fails", "/pay", async (page) => {
    await evmButton(page).click()
    assert(
      await settlesOn(
        page,
        "Copy failed",
        await tokenColor(page, "text-brick"),
      ),
      "the button does not read Copy failed in the error colour",
    )
    assertEquals(await announced(page), ["Copy failed"])
    assertEquals(await evmButton(page).count(), 1, "the button lost its name")
  })
})

Deno.test("the /pay copy button says Copy failed and leaves the clipboard alone when the address is empty or missing", async () => {
  await withPage("async-ok", "/pay", async (page) => {
    const brick = await tokenColor(page, "text-brick")
    await page.locator("#evm-addr").evaluate((el) => el.textContent = " ")
    await evmButton(page).click()
    assert(
      await settlesOn(page, "Copy failed", brick),
      "an empty address does not read Copy failed",
    )
    await page.locator("#btc-addr").evaluate((el) => el.remove())
    const bitcoin = page.getByRole("button", { name: "Copy Bitcoin address" })
    await bitcoin.click()
    await bitcoin.filter({ hasText: "Copy failed" }).waitFor({
      timeout: WAIT_MS,
    })
    assertEquals(await copied(page), [])
  })
})

Deno.test("the /pay copy button holds Copied for the full 3 seconds after the last of two quick presses", async () => {
  await withPage("async-ok", "/pay", async (page) => {
    const button = evmButton(page)
    const copiedState = button.filter({ hasText: "Copied" })
    await pauseClock(page)
    await button.click()
    await copiedState.waitFor({ timeout: WAIT_MS })
    await page.clock.runFor(2000)
    await button.click()
    await copiedState.waitFor({ timeout: WAIT_MS })
    await page.clock.runFor(2900)
    assertEquals(
      await copiedState.count(),
      1,
      "Copied did not last 2900 ms after the second press",
    )
    await page.clock.runFor(200)
    await button.filter({ hasText: "Copy EVM address" }).waitFor({
      timeout: WAIT_MS,
    })
  })
})

/** Stops the page's timers: from here they move only by `page.clock.runFor()`. */
async function pauseClock(page: Page): Promise<void> {
  await page.clock.install()
  await page.clock.pauseAt(Date.now() + 60_000)
}

/**
 * Presses the copy buttons `selector` matches one by one, and returns those
 * no longer under the pointer that pressed them once they read `outcome`.
 */
const movedAway = async (page: Page, selector: string, outcome: string) => {
  const moved: string[] = []
  const buttons = await page.locator(selector).all()
  assert(buttons.length > 0, `no copy button matches ${selector}`)
  for (const button of buttons) {
    const name = await button.getAttribute("aria-label")
    // A package row of /tools/ts-libs; opening one closes the one before it.
    await button.evaluate((el) =>
      el.closest("details")?.setAttribute("open", "")
    )
    const before = await button.boundingBox()
    assert(before, `${name} is not visible`)
    await button.evaluate((el: HTMLElement) => el.click())
    await button.filter({ hasText: outcome }).waitFor({ timeout: WAIT_MS })
    const after = await button.boundingBox()
    assert(after, `${name} vanished`)
    const x = before.x + before.width / 2
    const y = before.y + before.height / 2
    if (
      x < after.x || x > after.x + after.width || y < after.y ||
      y > after.y + after.height
    ) moved.push(`${name}: ${JSON.stringify({ before, after })}`)
  }
  return moved
}

const INSTALL_BUTTONS = `[data-copy-button][aria-label^="Copy the install"]`

Deno.test("copy buttons stay under the pointer on success or failure, and /pay and rostok buttons copy their own text", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    for (
      const [path, width, selector] of [
        ["/pay", 360, "[data-copy-button]"],
        ["/pay", 768, "[data-copy-button]"],
        ["/tools/rostok", 1440, INSTALL_BUTTONS],
        ["/tools/mig", 1024, INSTALL_BUTTONS],
        ["/tools/ts-libs", 360, INSTALL_BUTTONS],
      ] as const
    ) {
      for (
        const [mode, outcome] of [
          ["async-ok", "Copied"],
          ["fails", "Copy failed"],
        ] as const
      ) {
        const page = await newPage(browser, {
          viewport: { width, height: 800 },
        })
        await fakeClipboard(page, mode)
        const problems = watchProblems(page, site.origin)
        await page.goto(`${site.origin}${path}`, { waitUntil: "networkidle" })
        await waitUntilReady(page, COPY_BUTTONS_READY, problems)
        assertEquals(
          await movedAway(page, selector, outcome),
          [],
          `${path} at ${width}px, ${outcome}`,
        )
        if (path === "/tools/rostok" && mode === "async-ok") {
          const own = await page.locator(
            "#install-rostok, #band-install-rostok",
          ).allTextContents()
          assertEquals(own.length, 2)
          assertEquals(await copied(page), own.map((t) => t.trim()))
        }
        if (path === "/pay" && mode === "async-ok") {
          const own = await page.locator(
            "#evm-addr, #btc-addr, #sol-addr, #swift-acct, #swift-addr, #swift-ach, #swift-aba",
          ).allTextContents()
          assertEquals(await copied(page), own.map((t) => t.trim()))
        }
        await page.close()
      }
    }
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("COPY_BUTTONS_READY does not match while a copy button is disabled", async () => {
  const site = await startSite()
  let browser: Browser | undefined
  try {
    browser = await launchChromium()
    // Without JavaScript the buttons never hydrate, so they stay disabled.
    const page = await newPage(browser, { javaScriptEnabled: false })
    await page.goto(`${site.origin}/pay`)
    assertEquals(
      await page.getByRole("button", { name: /^Copy /, disabled: true })
        .count(),
      7,
      "disabled copy buttons",
    )
    assertEquals(await page.locator(COPY_BUTTONS_READY).count(), 0)
  } finally {
    await browser?.close()
    await site.stop()
  }
})

Deno.test("a post's code Copy button reads Copied on success and Copy failed when nothing could be copied", async () => {
  const slug = "building-mcp-servers-with-deno"
  assert(blogArticles.some((a) => a.slug === slug), "sample post is gone")
  await withPage("async-ok", `/blog/${slug}`, async (page) => {
    await page.locator("[data-copy-code]").first().click()
    await page.waitForFunction(() =>
      document.querySelector("[data-copy-code]")?.textContent === "Copied"
    )
  })
  await withPage("fails", `/blog/${slug}`, async (page) => {
    await page.locator("[data-copy-code]").first().click()
    await page.waitForFunction(() =>
      document.querySelector("[data-copy-code]")?.textContent === "Copy failed"
    )
  })
})

Deno.test("a post's code Copy button announces Copied and Copy failed by name, then reads Copy code again", async () => {
  // #783: the button's aria-label stayed "Copy code", so a screen reader
  // never heard the feedback a sighted visitor reads.
  const slug = "building-mcp-servers-with-deno"
  for (
    const [mode, feedback] of [["async-ok", "Copied"], [
      "fails",
      "Copy failed",
    ]] as const
  ) {
    await withPage(mode, `/blog/${slug}`, async (page) => {
      const button = page.locator(".blog-content [data-copy-code]").first()
      assertEquals(await button.getAttribute("aria-live"), "polite")
      await button.click()
      await page.getByRole("button", { name: feedback, exact: true }).first()
        .waitFor({ timeout: WAIT_MS })
      await page.waitForFunction(
        (b) => b?.textContent === "Copy",
        await button.elementHandle(),
        { timeout: WAIT_MS },
      )
      assertEquals(await button.getAttribute("aria-label"), "Copy code")
    })
  }
})

Deno.test("a post's code Copy button holds Copied for the full 3 seconds after the last of two quick clicks", async () => {
  await withPage(
    "async-ok",
    "/blog/building-mcp-servers-with-deno",
    async (page) => {
      const button = page.locator(".blog-content [data-copy-code]").first()
      const handle = await button.elementHandle()
      const reads = (text: string) =>
        page.waitForFunction(
          ([b, t]) => (b as Element).textContent === t,
          [handle, text] as const,
          { timeout: WAIT_MS },
        )
      await pauseClock(page)
      await button.click()
      await reads("Copied")
      await page.clock.runFor(2000)
      await button.click()
      // Lets the second click's handler restart the timer.
      await reads("Copied")
      // The first click's timer alone would read Copy 1 s from here.
      await page.clock.runFor(2900)
      assertEquals(await button.textContent(), "Copied")
      await page.clock.runFor(200)
      await reads("Copy")
    },
  )
})

Deno.test("a post's code Copy button reads Copied when the clipboard API rejects and the textarea fallback works", async () => {
  await withPage(
    "legacy-ok",
    "/blog/building-mcp-servers-with-deno",
    async (page) => {
      await page.locator("[data-copy-code]").first().click()
      await page.waitForFunction(() =>
        document.querySelector("[data-copy-code]")?.textContent === "Copied"
      )
      assertEquals((await copied(page)).length, 1)
    },
  )
})

Deno.test("a post's code Copy button copies a wrapped long line as written, with no added line break", async () => {
  // #596: code wraps on a phone through CSS only, so the copied text must
  // still be the fenced block from the post's source, line for line.
  const slug = "passkey-autofill-bitwarden-tab-focus"
  const source = await Deno.readTextFile(`content/blog/${slug}.md`)
  const block = /```[^\n]*\n([\s\S]*?)\n```/.exec(source)?.[1]
  assert(block, `content/blog/${slug}.md has no fenced code block`)
  await withPage("async-ok", `/blog/${slug}`, async (page) => {
    await page.setViewportSize({ width: 390, height: 844 })
    const lines = await page.locator(".blog-content pre").first().evaluate(
      (pre) => {
        const style = getComputedStyle(pre)
        const padding = parseFloat(style.paddingTop) +
          parseFloat(style.paddingBottom)
        return (pre.clientHeight - padding) / parseFloat(style.lineHeight)
      },
    )
    const sourceLines = block.split("\n").length
    assert(
      Math.round(lines) > sourceLines,
      `the first block shows ${lines} lines for ${sourceLines} in the source; nothing wrapped`,
    )
    await page.locator("[data-copy-code]").first().click()
    await page.waitForFunction(() =>
      document.querySelector("[data-copy-code]")?.textContent === "Copied"
    )
    assertEquals(await copied(page), [block])
  })
})

/** Runs a copy command of site search by its name. */
async function runCommand(page: Page, name: string) {
  await page.keyboard.press("Control+k")
  const dialog = page.locator("dialog[open]")
  await dialog.locator("input").fill("copy")
  await dialog.getByRole("option", { name }).click()
  await dialog.waitFor({ state: "hidden", timeout: WAIT_MS })
}

/**
 * The toast reading `text`, once it has slid in: fails when any of its corners
 * is off the screen or under something else, such as the phone tab bar.
 */
async function shownToast(page: Page, role: "status" | "alert", text: string) {
  const toast = page.getByRole(role).filter({ hasText: text }).last()
  assert(
    await toast.waitFor({ timeout: 5000 }).then(() => true, () => false),
    `no ${role} toast reads "${text}"`,
  )
  await settleTransitions(page)
  assert(
    await toast.evaluate((el) => {
      const r = el.getBoundingClientRect()
      // Inside the rounded corners.
      return [r.left + 8, r.right - 8].every((x) =>
        [r.top + 8, r.bottom - 8].every((y) =>
          el.contains(document.elementFromPoint(x, y))
        )
      )
    }),
    `"${text}" is covered or off the screen`,
  )
}

const COPIES = [
  ["Copy my email address", "Copied my email address."],
  ["Copy link to this page", "Copied the link to this page."],
] as const

for (const width of [360, 1440]) {
  Deno.test(`both search copy commands say they copied, seen and announced, at ${width}px`, async () => {
    await withPage("async-ok", "/pay", async (page) => {
      await page.setViewportSize({ width, height: 800 })
      for (const [command, said] of COPIES) {
        await runCommand(page, command)
        await shownToast(page, "status", said)
      }
      assertEquals(await copied(page), [EMAIL_ADDRESS, page.url()])
      // A second copy says so again.
      await runCommand(page, COPIES[0][0])
      await page.waitForFunction(
        (said) =>
          [...document.querySelectorAll('[role="status"]')]
            .filter((el) => el.textContent?.includes(said)).length === 2,
        COPIES[0][1],
        { timeout: WAIT_MS },
      )
    })
  })
}

Deno.test("both search copy commands say they could not copy, seen and announced as an alert", async () => {
  await withPage("fails", "/pay", async (page) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await runCommand(page, "Copy my email address")
    await shownToast(
      page,
      "alert",
      `Couldn't copy. My email address is ${EMAIL_ADDRESS}.`,
    )
    await runCommand(page, "Copy link to this page")
    await shownToast(
      page,
      "alert",
      "Couldn't copy. Copy the link from the address bar.",
    )
    // A toast leaves after 5 s by default; one to act on waits to be dismissed.
    const left = await page.getByRole("alert").last()
      .waitFor({ state: "hidden", timeout: 6000 })
      .then(() => true, () => false)
    assert(!left, "the failure message left on its own")
  })
})
