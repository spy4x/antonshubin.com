// #606: /tools/pursekin says the product is live and names no price, since the
// price changes on its own site. Needs a built site; see docs/testing.md.
import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import { startSite } from "../harness.ts"
import { jsonLd, pageBody, visibleText } from "../html.ts"

Deno.test("the Pursekin page says it is live, links its site, demo and pricing, and no longer says it is not ready", async () => {
  const site = await startSite()
  try {
    const html = await site.html("/tools/pursekin")
    assert(
      html.includes(
        "<title>Pursekin: a budget app for many currencies — Anton Shubin</title>",
      ),
      "title",
    )
    const page = pageBody(html)
    const text = visibleText(page)
    const start = page.indexOf("data-tool-hero")
    const hero = page.slice(start, page.indexOf("</header>", start))
    assert(visibleText(hero).includes("Sign-up is open"), "sign-up in hero")
    const caption = visibleText(
      hero.match(/<figcaption.*?<\/figcaption>/s)?.[0] ?? "",
    )
    assert(
      caption.includes("baht, pounds and euros") &&
        !caption.includes("dollars"),
      caption,
    )
    const band = page.slice(
      page.indexOf('data-tool-door="yourself"'),
      page.indexOf('data-tool-door="build"'),
    )
    assertEquals([...band.matchAll(/href="([^"]+)"/g)].map((m) => m[1]), [
      "https://pursekin.com",
      "https://pursekin.com/docs/self-host",
      "https://github.com/spy4x/pursekin",
    ])
    assert(
      /paid cloud.*free.*Docker Compose/i.test(visibleText(band)),
      visibleText(band),
    )
    assert(!/not ready|being rebuilt|being built now|Financy/i.test(text), text)
    for (
      const href of [
        "https://pursekin.com",
        "https://demo.pursekin.com",
        "https://pursekin.com/pricing",
      ]
    ) {
      assert(page.includes(`href="${href}"`), `no link to ${href}`)
    }
  } finally {
    await site.stop()
  }
})

Deno.test("the Pursekin page names no price of its own, in the text or the structured data", async () => {
  const site = await startSite()
  try {
    const html = await site.html("/tools/pursekin")
    const page = pageBody(html)
    // The closing band names the price of my own MVP service, not Pursekin's.
    const own = page.slice(0, page.indexOf("data-closing-band"))
    assert(!/[€$£]\s?\d/.test(visibleText(own)), "a price")
    assert(!JSON.stringify(jsonLd(html)).includes('"offers"'), "an offer")
  } finally {
    await site.stop()
  }
})

Deno.test("Pursekin and Issuemill are SoftwareApplication nodes that point at their own sites", async () => {
  const site = await startSite()
  try {
    for (
      const [slug, home] of [
        ["pursekin", "https://pursekin.com"],
        ["issuemill", "https://issuemill.com"],
      ]
    ) {
      const nodes = jsonLd(await site.html(`/tools/${slug}`)) as Record<
        string,
        unknown
      >[]
      const app = nodes.find((n) => n["@type"] === "SoftwareApplication")
      assert(app, `${slug}: no SoftwareApplication`)
      assertEquals(app.url, home, `${slug}: url`)
      assertEquals(app.sameAs, [home], `${slug}: sameAs`)
    }
  } finally {
    await site.stop()
  }
})
