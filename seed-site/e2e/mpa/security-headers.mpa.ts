/// <reference lib="deno.ns" />
import { type APIResponse, expect, test } from "@playwright/test"
import { watchCspViolations } from "../fixtures/csp.ts"
import { uuidV7 } from "@jsr/spy4x__platform/universal/uuid"

/** The stand-in Umami's origin (`e2e/mpa/run.sh`): analytics is on in these tests. */
const UMAMI = Deno.env.get("MPA_UMAMI_ORIGIN")!
/** The stand-in calendar's origin. */
const SCHEDULER = new URL(Deno.env.get("SCHEDULE_URL")!).origin

/**
 * Checks the headers of `response`. No answer allows an inline script: a page's islands wake from
 * a script file. Only the blog's list and post pages (`blogPage`) allow `https:` images. The home
 * page (`homeFrames`) frames its video and, once a brief is sent, the calendar, as `middleware.ts`
 * does.
 */
function expectSecurityHeaders(
  response: APIResponse,
  { blogPage = false, homeFrames = false } = {},
) {
  const headers = response.headers()
  expect(headers["content-security-policy"]).toBe(
    `default-src 'self'; script-src 'self' ${UMAMI}; style-src 'self'; ` +
      `img-src 'self' data:${blogPage ? " https:" : ""}; ` +
      `connect-src 'self' ${UMAMI}; object-src 'none'; base-uri 'self'; ` +
      "form-action 'self'; " +
      "frame-ancestors 'none'" +
      (homeFrames ? `; frame-src 'self' https://www.youtube-nocookie.com ${SCHEDULER}` : ""),
  )
  expect(headers["x-content-type-options"]).toBe("nosniff")
  expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin")
  expect(headers["x-frame-options"]).toBe("DENY")
  expect(headers["strict-transport-security"]).toBe("max-age=15552000; includeSubDomains")
}

test("the website sends the security headers with a page, its stylesheet and an unknown address", async ({ request }) => {
  const page = await request.get("/")
  expect(page.status()).toBe(200)
  expectSecurityHeaders(page, { homeFrames: true })

  const stylesheet = (await page.text()).match(/<link rel="stylesheet" href="([^"]+)"/)![1]
  const css = await request.get(stylesheet.replaceAll("&amp;", "&"))
  expect(css.status()).toBe(200)
  expect(css.headers()["content-type"]).toContain("text/css")
  expectSecurityHeaders(css)

  const unknown = await request.get("/no-such-page")
  expect(unknown.status()).toBe(404)
  expectSecurityHeaders(unknown)
  // The error page keeps the site's frame, so the visitor can go on from it.
  expect(await unknown.text()).toContain("Page not found")
  expect(await unknown.text()).toContain("Main navigation")

  // A post's page, here one that is not live, may show the post's https: images.
  const post = await request.get("/blog/no-such-post")
  expect(post.status()).toBe(404)
  expectSecurityHeaders(post, { blogPage: true })
  // The list draws each post's cover, so it allows https: images too.
  expectSecurityHeaders(await request.get("/blog"), { blogPage: true })
  expectSecurityHeaders(await request.get("/blogs/a-post"))
})

test("the website lets other origins embed its images and no other answer (#1724)", async ({ request }) => {
  const image = await request.get("/og/home.png")
  expect(image.status()).toBe(200)
  expect(image.headers()["content-type"]).toBe("image/png")
  expect(image.headers()["cross-origin-resource-policy"]).toBe("cross-origin")

  const page = await request.get("/")
  expect(page.headers()["cross-origin-resource-policy"]).toBe("same-origin")
})

test("a visitor walks the website and its forms without a refusal under the content security policy", async ({ context, page }) => {
  const violations = await watchCspViolations(context)

  // The stylesheet is asked for and applied: a refused one is never requested.
  const stylesheet = page.waitForResponse((response) => response.url().includes("/assets/"))
  await page.goto("/")
  expect((await stylesheet).status()).toBe(200)
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "I take the whole software side off your plate.",
  )
  expect(await page.evaluate(() => document.styleSheets.length)).toBeGreaterThan(0)

  const email = `mpa-csp-${uuidV7().slice(-8)}@example.com`
  await page.goto("/privacy")
  await page.locator("[data-e2e=footer-subscribe-email]").fill(email)
  await page.locator("[data-e2e=footer-subscribe-submit]").click()
  await expect(page.locator("[data-e2e=subscribe-sent]")).toBeVisible()

  expect(violations).toEqual([])
})
