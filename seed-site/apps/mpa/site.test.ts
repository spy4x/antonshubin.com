import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { HONEYPOT_FIELD_NAME } from "@spy4x/platform/universal/honeypot"
import { App, asset, registerIslands } from "@spy4x/preact-server"
import SiteSearchIsland from "./islands/site-search.tsx"
import AppWrapper from "./routes/_app.tsx"
import Layout from "./routes/_layout.tsx"
import About from "./routes/[[lang]]/about.tsx"
import WhyNotJustAi from "./routes/[[lang]]/why-not-just-ai.tsx"
import { handler as saasGuide } from "./routes/[[lang]]/saas-architecture-guide.tsx"
import HowIWork from "./routes/[[lang]]/how-i-work.tsx"
import Infrastructure from "./routes/[[lang]]/infrastructure.tsx"
import Book from "./routes/[[lang]]/book.tsx"
import Home, { HOME_HEAD } from "./routes/index.tsx"
import Work from "./routes/work/index.tsx"
import Tools from "./routes/tools/index.tsx"
import Pay, { PAY_HEAD } from "./routes/[[lang]]/pay.tsx"
import Privacy, { PRIVACY_HEAD } from "./routes/[[lang]]/privacy.tsx"
import Connectful from "./routes/work/connectful.tsx"
import Corecircle from "./routes/work/corecircle.tsx"
import Foodrazor from "./routes/work/foodrazor.tsx"
import TruthOrDare from "./routes/work/truth-or-dare.tsx"
import Roley from "./routes/work/roley.tsx"
import Smartlite from "./routes/work/smartlite.tsx"
import Sogroya from "./routes/work/sogroya.tsx"
import { handler as caseHandler } from "./routes/work/[slug].tsx"
import { handler as toolHandler } from "./routes/tools/[slug].tsx"
import CaldavMcp from "./routes/tools/caldav-mcp.tsx"
import CaldavTasksWeb from "./routes/tools/caldav-tasks-web.tsx"
import Issuemill from "./routes/tools/issuemill.tsx"
import Mig from "./routes/tools/mig.tsx"
import Oko from "./routes/tools/oko.tsx"
import PreactComponents from "./routes/tools/preact-components.tsx"
import Rostok from "./routes/tools/rostok.tsx"
import Seed from "./routes/tools/seed.tsx"
import TsLibs from "./routes/tools/ts-libs.tsx"
import Dotfiles from "./routes/tools/dotfiles.tsx"
import Zond from "./routes/tools/zond.tsx"
import { handler as robots } from "./routes/robots.txt.ts"
import { handler as subscribe } from "./routes/[[lang]]/subscribe/index.ts"
import { handler as theme } from "./routes/theme.js.ts"
import { handler as sitemap } from "./routes/sitemap.xml.ts"
import { handler as llms } from "./routes/llms.txt.ts"
import CatalogIndex from "./routes/catalog/index.tsx"
import { handler as service } from "./routes/catalog/[slug].tsx"
import { handler as unsubscribe } from "./routes/[[lang]]/unsubscribe.ts"
import { pageMiddleware } from "./middleware.ts"
import { ogImageAlt, type OgImageKey, REPOSITORY_URL } from "./site.tsx"
import { SITE_PAGES, type SitePage } from "./pages.ts"
import { SITE_NAME } from "./brand.ts"
import { localePath, SITE_LANGUAGES } from "./languages.ts"
import type { MpaConfig } from "./config.ts"
import type { State } from "./utils.ts"

/** Every address of `pages` the sitemap lists, in its order: each language of a translated page. */
const everyLanguage = (pages: readonly SitePage[]) =>
  pages.flatMap(({ path, oneLanguage }) =>
    oneLanguage ? [path] : SITE_LANGUAGES.map((language) => localePath(language, path))
  )

/** The website on its own domain, so a link to the website and a link to the SPA differ. */
const config = {
  apiUrl: "http://api:8000",
  webAppOrigin: "https://www.example.com",
  apiOrigin: "https://app.example.com",
}
const site = config.webAppOrigin
const info = {
  remoteAddr: { transport: "tcp", hostname: "192.0.2.7", port: 4000 },
  completed: Promise.resolve(),
} as Deno.ServeHandlerInfo<Deno.NetAddr>

/** The API the website's pages may ask: the SaaS guide reads the blog's posts, none here. */
const neverCalled = (input: URL | Request | string) =>
  String(input).endsWith("/api/blog/posts")
    ? Promise.resolve(Response.json({ posts: [] }))
    : Promise.reject(new Error("the website called the API"))

// The build registers every island; this test registers the one whose props it reads.
registerIslands({ "./islands/site-search.tsx": { default: SiteSearchIsland } })

/** A page component, typed for `App.route`: `define.page` types its props for one handler. */
const view = (component: unknown) => component as Parameters<App<State>["appWrapper"]>[0]

/** The website's pages behind its middleware and its `_app` document, as in production. */
function siteWith(newsletter: () => boolean, siteConfig: MpaConfig = config) {
  return new App<State>()
    .use(pageMiddleware(siteConfig, neverCalled, newsletter))
    .appWrapper(view(AppWrapper))
    .layout("*", view(Layout))
    .route("/", { component: view(Home) })
    .route("{/:lang}?/about", { component: view(About) })
    .route("{/:lang}?/why-not-just-ai", { component: view(WhyNotJustAi) })
    .route("{/:lang}?/how-i-work", { component: view(HowIWork) })
    .route("{/:lang}?/infrastructure", { component: view(Infrastructure) })
    .get("/saas-architecture-guide", saasGuide.GET!)
    .route("/work", { component: view(Work) })
    .route("/tools", { component: view(Tools) })
    .route("/catalog", { component: view(CatalogIndex) })
    .get("/catalog/:slug", service.GET!)
    .route("/work/connectful", { component: view(Connectful) })
    .route("/work/sogroya", { component: view(Sogroya) })
    .route("/work/roley", { component: view(Roley) })
    .route("/work/smartlite", { component: view(Smartlite) })
    .route("/work/corecircle", { component: view(Corecircle) })
    .route("/work/foodrazor", { component: view(Foodrazor) })
    .route("/work/truth-or-dare", { component: view(TruthOrDare) })
    .route("/work/:slug", { handler: caseHandler })
    .route("/tools/caldav-mcp", { component: view(CaldavMcp) })
    .route("/tools/caldav-tasks-web", { component: view(CaldavTasksWeb) })
    .route("/tools/issuemill", { component: view(Issuemill) })
    .route("/tools/mig", { component: view(Mig) })
    .route("/tools/oko", { component: view(Oko) })
    .route("/tools/preact-components", { component: view(PreactComponents) })
    .route("/tools/rostok", { component: view(Rostok) })
    .route("/tools/seed", { component: view(Seed) })
    .route("/tools/ts-libs", { component: view(TsLibs) })
    .route("/tools/dotfiles", { component: view(Dotfiles) })
    .route("/tools/zond", { component: view(Zond) })
    .route("/tools/:slug", { handler: toolHandler })
    .route("/privacy", { component: view(Privacy) })
    .route("{/:lang}?/book", { component: view(Book) })
    .route("{/:lang}?/pay", { component: view(Pay) })
    .get("/subscribe", subscribe.GET!)
    .get("/robots.txt", robots.GET!)
    .get("/theme.js", theme.GET!)
    .get("/sitemap.xml", sitemap.GET!)
    .get("/llms.txt", llms.GET!)
    .get("/unsubscribe", unsubscribe.GET!)
    .handler()
}
const handler = siteWith(() => true)
/** The same website while the API takes no subscriptions. */
const withoutNewsletter = siteWith(() => false)
/** The same website counting visits in a Umami. */
const UMAMI = {
  origin: "https://stats.example.com",
  websiteId: "0199f1a2-0000-7000-8000-000000000001",
}
/** The home page shows its Book buttons only with a scheduler (`SCHEDULE_URL`). */
const SCHEDULE_URL = "https://meet.example.com/intro"
const withSchedule = siteWith(() => true, { ...config, scheduleUrl: SCHEDULE_URL })
const withAnalytics = siteWith(() => true, {
  ...config,
  analytics: UMAMI,
  scheduleUrl: SCHEDULE_URL,
})

async function page(path: string, app = handler): Promise<{ status: number; html: string }> {
  const response = await app(new Request(`${site}${path}`), info)
  return { status: response.status, html: await response.text() }
}

/** The `<a>` whose text is `text`, or `undefined`: its whole opening tag, to read `href` from. */
function linkNamed(html: string, text: string): string | undefined {
  return [...html.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/g)]
    .find((match) => linkText(match[1]) === text)?.[0]
}

/** A link's text as a reader hears it: its tags dropped and its whitespace collapsed. */
function linkText(inner: string): string {
  return inner.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()
}

function hrefOf(tag: string | undefined): string | undefined {
  return tag?.match(/href="([^"]*)"/)?.[1]
}

function headingOne(html: string): string | undefined {
  return html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/)?.[1].replace(/<[^>]+>/g, "").trim()
}

/** The `content` of the `<meta>` whose `property` or `name` is `key`. */
function metaContent(html: string, key: string): string | undefined {
  // The text a reader sees, so a quote in a description counts as one character, not as `&quot;`.
  return html.match(new RegExp(`<meta (?:property|name)="${key}" content="([^"]*)"`))?.[1]
    .replaceAll("&quot;", `"`).replaceAll("&#39;", "'").replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">").replaceAll("&amp;", "&")
}

/** The entities of the page's JSON-LD `@graph`, or none when the page has no structured data. */
function jsonLdGraph(html: string): Record<string, unknown>[] {
  const scripts = [
    ...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g),
  ]
  return scripts.flatMap((match) => JSON.parse(match[1])["@graph"])
}

/** Whether a JSON-LD entity has the type `type`, alone or among several. */
function isType(entity: Record<string, unknown>, type: string): boolean {
  return [entity["@type"]].flat().includes(type)
}

/**
 * Every `@id` a graph defines (an object with more than its id) and every one it only points at
 * (an object that holds nothing but `@id`), at any depth.
 */
function graphIds(graph: unknown): { defined: Set<string>; referenced: Set<string> } {
  const defined = new Set<string>()
  const referenced = new Set<string>()
  const walk = (value: unknown): void => {
    if (Array.isArray(value)) return value.forEach(walk)
    if (!value || typeof value !== "object") return
    const record = value as Record<string, unknown>
    if (typeof record["@id"] === "string") {
      ;(Object.keys(record).length === 1 ? referenced : defined).add(record["@id"])
    }
    Object.values(record).forEach(walk)
  }
  walk(graph)
  return { defined, referenced }
}

/** The markup between the first opening `<tag` and its matching close, for a tag never nested. */
function element(html: string, tag: string): string | undefined {
  return html.match(new RegExp(`<${tag}\\b[\\s\\S]*?</${tag}>`))?.[0]
}

describe("the public website", () => {
  it("answers the home page with its heading, the Book link and its head tags", async () => {
    const { status, html } = await page("/", withSchedule)

    expect(status).toBe(200)
    expect(headingOne(html)).toBe(
      "Anton Shubin, senior full-stack engineer and tech leadI take the whole software side off your plate.",
    )
    expect(hrefOf(linkNamed(html, "Book a free 30-minute call"))).toBe(`/book`)
    expect(html).toContain(
      `<title>Anton Shubin | Senior Full-Stack Engineer &amp; Tech Lead</title>`,
    )
    expect(html).toContain(`<link rel="canonical" href="${site}/"`)
    expect(metaContent(html, "og:url")).toBe(`${site}/`)
    expect(metaContent(html, "description")).toBe(HOME_HEAD.description)
    expect(html.match(/<title>/g)).toHaveLength(1)
  })

  it("keeps every title within 60 characters, a tool or catalog page within 70, and naming the site once, a case page at most once, and every description within 155", async () => {
    for (const { path } of SITE_PAGES) {
      const { html } = await page(path)
      const title = html.match(/<title>([^<]*)<\/title>/)![1].replaceAll("&#39;", "'").replaceAll(
        "&amp;",
        "&",
      )
      const description = metaContent(html, "description")!

      // A tool or catalog page may run to 70 characters, because the live site's titles are longer.
      // Two catalog titles are still shortened to fit.
      const most = /^\/(tools\/|catalog)/.test(path) ? 70 : 60
      expect(title.length, `${path}: ${title}`).toBeLessThanOrEqual(most)
      const names = title.split(SITE_NAME).length - 1
      // A case page whose headline leaves no room for the site's name does without it.
      const least = path.startsWith("/work/") ? 0 : 1
      expect(names, `${path}: ${title}`).toBeGreaterThanOrEqual(least)
      expect(names, `${path}: ${title}`).toBeLessThanOrEqual(1)
      expect(description.length, `${path}: ${description}`).toBeLessThanOrEqual(155)
    }
  })

  it("preloads no font on any page, so a visitor's own fonts draw it at once", async () => {
    for (const { path } of SITE_PAGES) {
      const preloads = (await page(path)).html.match(/<link[^>]*rel="preload"[^>]*as="font"[^>]*>/g)
      expect(preloads, path).toBeNull()
    }
  })

  it("points every page's canonical address at the path pages.ts lists", async () => {
    for (const { path } of SITE_PAGES) {
      const { html } = await page(path)

      expect(html, path).toContain(`<link rel="canonical" href="${site}${path}"`)
    }
  })

  it("gives every page the Seed mark as its tab icon and the canvas of the page's palette as its theme colour", async () => {
    for (const path of ["/", "/privacy", "/subscribe"]) {
      const { html } = await page(path)

      expect(html, path).toContain(`<link rel="icon" type="image/svg+xml" href="/favicon.svg"`)
      // Dark only with JavaScript on, since only /theme.js darkens the page.
      expect(html, path).toContain(
        `<meta name="theme-color" content="#f3f4f6" media="not all and (prefers-color-scheme: dark) and (scripting: enabled)"`,
      )
      expect(html, path).toContain(
        `<meta name="theme-color" content="#080b10" media="(prefers-color-scheme: dark) and (scripting: enabled)"`,
      )
    }
  })

  it("starts every page with a link that skips to the main content, then one header, main and footer", async () => {
    for (const path of ["/", "/privacy", "/subscribe"]) {
      const { html } = await page(path)
      const body = html.slice(html.indexOf("<body"))

      expect(body.match(/<a\b[^>]*>/)?.[0], path).toContain(`href="#main"`)
      expect(linkNamed(body, "Skip to content"), path).toContain(`href="#main"`)
      expect(body.match(/<main\b[^>]*>/g), path).toEqual([
        `<main id="main" tabindex="-1" class="outline-none">`,
      ])
      // The site's own header and footer; a page may add a header of its own inside `<main>`.
      expect(body.slice(0, body.indexOf("<main")).match(/<header\b/g), path).toHaveLength(1)
      expect(body.slice(body.indexOf("</main>")).match(/<footer\b/g), path).toHaveLength(1)
    }
  })

  /** Every link in `html`: its text, its address, and `sheet` for one only the phone menu shows. */
  const linksIn = (html: string) =>
    [...html.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/g)].map((match) =>
      [linkText(match[1]), hrefOf(match[0])].concat(
        match[0].includes("data-sheet-only") ? ["sheet"] : [],
      )
    )

  /** The website of a blog with a live post, whose header and footer lead to Writing. */
  const withBlog = new App<State>()
    .use(pageMiddleware(config, neverCalled, () => true))
    .use((ctx) => {
      ctx.state.blog = true
      return ctx.next()
    })
    .appWrapper(view(AppWrapper))
    .layout("*", view(Layout))
    .route("/", { component: view(Home) })
    .handler()

  it("marks the header's Home link as the current page on the home page alone", async () => {
    const homeLinks = async (path: string) =>
      element((await page(path)).html, "header")!.match(/<a\b[^>]*>Home<\/a>/g)!

    for (const link of await homeLinks("/")) expect(link).toContain(`aria-current="page"`)
    for (const link of await homeLinks("/about")) expect(link).not.toContain("aria-current")
  })

  it("gives the footer's signup the id that Subscribe leads to", async () => {
    const footer = element((await page("/", withBlog)).html, "footer")!

    expect(footer).toMatch(/<section\b[^>]*\bid="newsletter-heading"/)
  })

  it("offers the newsletter and RSS in the search palette only once a post is live", async () => {
    const withPost = (await page("/", withBlog)).html
    const without = (await page("/")).html

    for (const command of ["Subscribe to the newsletter", "Open the RSS feed"]) {
      expect(withPost).toContain(command)
      expect(without).not.toContain(command)
    }
  })

  it("leads the header to today's pages, Home, About and Infrastructure only in the phone menu", async () => {
    const header = element((await page("/", withBlog)).html, "header")!
    const panel = element(header, "details")!

    expect(linksIn(panel)).toEqual([
      ["Home", "/", "sheet"],
      ["About", "/about", "sheet"],
      ["Work", "/work"],
      ["Services", "/catalog"],
      ["Writing", "/blog"],
      ["Tools", "/tools"],
      ["How I work", "/how-i-work"],
      ["Infrastructure", "/infrastructure", "sheet"],
      ["Contact", "/book#brief"],
    ])
    // The wide screen's row draws the same list, and hides the phone menu's own entries.
    expect(linksIn(element(header, "nav")!)).toEqual(linksIn(panel))
    expect(header.match(/<header\b[^>]*>/)![0]).toContain("[data-sheet-only]]:hidden")
    expect(header).not.toContain("github.com")
    expect(header).not.toContain("/try")
  })

  it("counts the header's Contact as today's book or brief click", async () => {
    for (
      const [app, event, to] of [
        [withSchedule, "book", "/book"],
        [handler, "brief", "/book#brief"],
      ] as const
    ) {
      const header = element((await page("/", app)).html, "header")!
      const contact = linkNamed(header, "Contact")!

      expect(hrefOf(contact), event).toBe(to)
      expect(contact, event).toContain(`data-umami-event="${event}"`)
      expect(contact, event).toContain(`data-umami-event-place="nav"`)
    }
  })

  it("ends every page with today's footer columns", async () => {
    const footer = element((await page("/", withBlog)).html, "footer")!
    const columns = [...footer.matchAll(/<h2[^>]*>([^<]*)<\/h2>\s*<ul[^>]*>([\s\S]*?)<\/ul>/g)]
      .map((match) => [match[1], linksIn(match[2])])

    expect(columns).toEqual([
      ["Site", [
        ["Work", "/work"],
        ["Services", "/catalog"],
        ["Writing", "/blog"],
        ["Subscribe", "/blog#newsletter-heading"],
        ["Tools", "/tools"],
        ["How I work", "/how-i-work"],
        ["Infrastructure", "/infrastructure"],
        ["About", "/about"],
        ["Why not just AI?", "/why-not-just-ai"],
        ["Privacy", "/privacy"],
      ]],
      ["Contact", [
        ["Send a written brief", "/book#brief"],
        ["Email", "mailto:hi@antonshubin.com"],
        ["Telegram", "https://t.me/spy4x"],
      ]],
      ["Elsewhere", [
        ["GitHub", "https://github.com/spy4x"],
        ["LinkedIn", "https://www.linkedin.com/in/anton-shubin"],
        ["Dev.to", "https://dev.to/anton_shubin_f26b3cb5a572"],
        ["YouTube", "https://www.youtube.com/@anton-shubin"],
        ["Upwork", "https://www.upwork.com/freelancers/ashubin"],
        ["X", "https://x.com/spy4x"],
      ]],
      ["For machines", [
        ["RSS", "/rss.xml"],
        ["llms.txt", "/llms.txt"],
        ["sitemap.xml", "/sitemap.xml"],
      ]],
    ])
    const scheduled = element((await page("/", withSchedule)).html, "footer")!
    expect(hrefOf(linkNamed(scheduled, "Book a free 30-minute call"))).toBe("/book")
  })

  it("says under every page who he is, where, who invoices and whose copyright it is", async () => {
    const footer = element((await page("/")).html, "footer")!
    const text = footer.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ")
      .replaceAll("&amp;", "&").replaceAll("&#39;", "'")

    expect(text).toContain("Anton Shubin")
    expect(text).toContain("Senior Full-Stack Engineer & Tech Lead")
    expect(text).toContain("Singapore (UTC+8)")
    expect(text).toContain(
      "Invoices are issued by NeatSoft PTE LTD, Singapore (UEN 202300222R), where I'm co-founder and CEO.",
    )
    expect(text).toContain(`© ${new Date().getUTCFullYear()} Anton Shubin`)
  })

  const ogCards: [string, OgImageKey][] = [
    ["/", "home"],
    ["/subscribe", "subscribe"],
    ["/privacy", "home"],
  ]
  for (const path of ["/", "/subscribe"]) {
    it(`describes the card of ${path} with the words drawn on it`, async () => {
      const { html } = await page(path)

      expect(metaContent(html, "og:image:alt")).toBe(
        "Anton Shubin. Senior Full-Stack Engineer & Tech Lead.",
      )
    })
  }

  for (const [path, key] of ogCards) {
    it(`shares ${path} with the ${key} card, its size and its alt text`, async () => {
      const { html } = await page(path)

      expect(metaContent(html, "og:image")).toBe(`${site}${asset(`/og/${key}.png`)}`)
      expect(metaContent(html, "og:image:width")).toBe("1200")
      expect(metaContent(html, "og:image:height")).toBe("630")
      expect(metaContent(html, "og:image:alt")).toBe(ogImageAlt(key))
      expect(metaContent(html, "og:site_name")).toBe(SITE_NAME)
    })
  }

  it("calls 2FA, groups and per-member billing by one name, the app's, on every page", async () => {
    // The home, about, why not just AI, how I work, work, client project and catalog pages are the
    // author's own, about his team and services, not the app.
    for (
      const { path } of SITE_PAGES.filter(({ path }) =>
        path !== "/" && path !== "/about" && path !== "/why-not-just-ai" &&
        path !== "/how-i-work" && !path.startsWith("/work") && path !== "/infrastructure" &&
        path !== "/saas-architecture-guide" &&
        path !== "/privacy" && path !== "/book" && path !== "/tools" &&
        !path.startsWith("/catalog")
      )
    ) {
      const { html } = await page(path)
      // What a reader hears or a crawler reads: the text, and the alt, title, label and meta words.
      const words = [...html.matchAll(/\b(?:alt|title|aria-label|content)="([^"]*)"/g)]
        .map((match) => match[1])
      const text = [html.replace(/<[^>]+>/g, " "), ...words].join(" ")
        .replace(/\s+/g, " ")

      // `/tools/seed` keeps antonshubin.com's words, which say "second factor" of the sign-in.
      if (path !== "/tools/seed") expect(text, path).not.toMatch(/second factor/i)
      // A tool page offers to build something like it for the reader's own team.
      if (!path.startsWith("/tools/")) expect(text, path).not.toMatch(/\b(?:teams?|seats?)\b/i)
      expect(text, path).not.toMatch(/server you own/i)
    }
  })

  it('names every link for where it goes, never a bare "Learn more"', async () => {
    // The generic texts Lighthouse's "Links do not have descriptive text" audit flags.
    const generic =
      /^(?:click here|click this|go|here|information|learn more|more|more info|more information|read more|right here|see more|start|this)$/i
    for (const { path } of SITE_PAGES) {
      const { html } = await page(path)
      const names = [...html.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/g)].map((match) =>
        linkText(match[1])
      )

      expect(names.filter((name) => generic.test(name)), path).toEqual([])
    }
  })

  it("describes Seed as one product, with one id that the pages about it point at", async () => {
    const projectIds = new Set<string>()
    const serviceIds = new Set<string>()
    for (const { path } of SITE_PAGES.filter(({ path }) => path.startsWith("/catalog/"))) {
      const { defined } = graphIds(jsonLdGraph((await page(path)).html))
      for (const id of defined) if (id.endsWith("#service")) serviceIds.add(id)
    }
    for (const { path } of SITE_PAGES.filter(({ path }) => path.startsWith("/work/"))) {
      const { defined } = graphIds(jsonLdGraph((await page(path)).html))
      for (const id of defined) if (id.endsWith("#project")) projectIds.add(id)
    }
    for (const { path } of SITE_PAGES) {
      const graph = jsonLdGraph((await page(path)).html)
      const { defined, referenced } = graphIds(graph)
      defined.add(`${site}/#website`)
      // The work page lists the project nodes that the project pages define.
      if (path === "/work") projectIds.forEach((id) => defined.add(id))
      // The catalog page lists the service nodes that the service pages define.
      if (path === "/catalog") serviceIds.forEach((id) => defined.add(id))
      // The infrastructure page mentions the tool pages' nodes, which come with the tools pages.
      if (path === "/infrastructure") {
        for (const id of referenced) if (id.endsWith(`#tool`)) defined.add(id)
      }
      // A tool page names the posts about it, whose nodes the post pages define.
      if (path.startsWith("/tools/")) {
        for (const id of referenced) if (id.endsWith(`#article`)) defined.add(id)
      }

      for (const id of referenced) expect(defined.has(id), `${path} points at ${id}`).toBe(true)
      for (const entity of graph) {
        // A tool page also describes its own tool, under an id named after the page.
        const own = path.startsWith("/tools/") &&
          String(entity["@id"]).startsWith(`https://antonshubin.com${path}#`)
        if (own) continue
        if (isType(entity, "SoftwareApplication") || isType(entity, "SoftwareSourceCode")) {
          expect(entity["@id"], path).toBe(`${site}/#software`)
        }
      }
    }
  })

  it("names the author's profiles and company, as antonshubin.com does", async () => {
    const graph = jsonLdGraph((await page("/")).html)

    const person = graph.find((entity) => isType(entity, "Person"))!
    expect(person.sameAs).toEqual(expect.arrayContaining([
      "https://github.com/spy4x",
      "https://www.linkedin.com/in/anton-shubin",
      "https://www.upwork.com/freelancers/ashubin",
    ]))
    expect(person.jobTitle).toBe("Senior Full-Stack Engineer & Tech Lead")
    expect(person.worksFor).toEqual({
      "@type": "Role",
      roleName: "Co-Founder and CEO",
      worksFor: { "@id": "https://neatsoft.dev/#org" },
    })
    expect(graph.find((entity) => entity["@id"] === "https://neatsoft.dev/#org")).toMatchObject({
      "@type": "Organization",
      name: "NeatSoft PTE LTD",
      url: "https://neatsoft.dev",
    })
  })

  it("roots every page's breadcrumb trail at the home page's full address", async () => {
    // The home page is the root itself, and the newsletter page has no structured data.
    for (const { path } of SITE_PAGES.filter(({ path }) => path !== "/" && path !== "/subscribe")) {
      const graph = jsonLdGraph((await page(path)).html)
      const crumbs = graph.find((entity) => isType(entity, "BreadcrumbList"))

      expect(crumbs, path).toBeDefined()
      expect((crumbs!.itemListElement as unknown[])[0], path).toEqual({
        "@type": "ListItem",
        position: 1,
        name: SITE_NAME,
        item: `${site}/`,
      })
    }
  })

  it("serves the theme script from its own origin, as the content security policy requires", async () => {
    const { html } = await page("/")
    const response = await handler(new Request(`${site}/theme.js`), info)

    expect(html).toMatch(/<head>[\s\S]*<script src="\/theme.js"[^>]*><\/script>[\s\S]*<\/head>/)
    expect(response.status).toBe(200)
    expect(response.headers.get("content-type")).toBe("text/javascript; charset=utf-8")
    expect(await response.text()).toContain("prefers-color-scheme")
  })

  it("answers an unknown address with the old website's 404: its heading, buttons, email line and no index", async () => {
    const { status, html } = await page("/nope")

    expect(status).toBe(404)
    expect(headingOne(html)).toBe("Page not found")
    expect(html).toContain(`<title>Page not found — Anton Shubin</title>`)
    expect(html).toContain(`name="robots" content="noindex`)
    expect(html).toContain(`data-analytics-view="not-found"`)
    const main = element(html, "main")!
    expect(hrefOf(linkNamed(main, "Home"))).toBe("/")
    expect(hrefOf(linkNamed(main, "Work"))).toBe("/work")
    expect(hrefOf(linkNamed(main, "Tools"))).toBe("/tools")
    expect(hrefOf(linkNamed(main, "Writing"))).toBe("/blog")
    const email = linkNamed(main, "hi@antonshubin.com")
    expect(hrefOf(email)).toBe("mailto:hi@antonshubin.com")
    expect(email).toContain(`data-umami-event="outbound"`)
    expect(email).toContain(`data-umami-event-to="email"`)
  })

  it("answers an unknown project with the 404 whose first button goes back to Work", async () => {
    const { status, html } = await page("/work/no-such-project")

    expect(status).toBe(404)
    const first = element(html, "main")!.match(/<a\b[^>]*>\s*Back to Work\s*<\/a>/)
    expect(hrefOf(first?.[0])).toBe("/work")
    expect(linkNamed(element(html, "main")!, "Home")).toBeUndefined()
  })

  it("never announces a footer link to a part of a page as the current page", async () => {
    for (const [path, href] of [[`/privacy`, `/book#brief`], [`/book`, `#brief`]]) {
      const { html } = await page(path)
      const footer = element(html, `footer`)!
      const anchors = [...footer.matchAll(/<a\b[^>]*href="[^"]*#[^"]*"[^>]*>/g)].map((m) => m[0])
      expect(anchors.map(hrefOf), path).toEqual([href])
      for (const anchor of anchors) expect(anchor, path).not.toContain(`aria-current="page"`)
    }
  })

  it("links the legal page and posts the footer's newsletter form to /subscribe", async () => {
    const { html } = await page("/privacy")

    expect(hrefOf(linkNamed(html, "Privacy"))).toBe("/privacy")
    const form = html.match(/<form method="post" action="\/subscribe"[\s\S]*?<\/form>/)?.[0]
    expect(form).toContain(`name="list" value="news"`)
    expect(form).toContain(`name="email"`)
  })

  it("puts the honeypot field in the footer's newsletter form, on the home page as elsewhere", async () => {
    for (const path of ["/", "/privacy"]) {
      const { html } = await page(path)
      const form = html.match(/<form method="post" action="\/subscribe"[\s\S]*?<\/form>/)?.[0]
      expect(form).toContain(`name="${HONEYPOT_FIELD_NAME}"`)
    }
  })

  it("offers the newsletter form once on the home page, in the footer, as on every other page (#1341)", async () => {
    for (const path of ["/", "/privacy"]) {
      const { html } = await page(path)

      expect(html.match(/<form method="post" action="\/subscribe"/g), path).toHaveLength(1)
      expect(html, path).toContain(`id="footer-news"`)
      expect(html, path).not.toContain(`id="newsletter-title"`)
    }
  })

  it("offers no newsletter form on any page while subscriptions are off, and keeps the rest of the footer", async () => {
    for (const path of ["/", "/privacy"]) {
      const { status, html } = await page(path, withoutNewsletter)

      expect(status, path).toBe(200)
      expect(html, path).not.toContain(`action="/subscribe"`)
      expect(html, path).not.toContain(`id="footer-news"`)
      expect(hrefOf(linkNamed(html, "Privacy")), path).toBe("/privacy")
    }
  })

  it("leaves the newsletter page out of the sitemap while subscriptions are off", async () => {
    const response = await withoutNewsletter(new Request(`${site}/sitemap.xml`), info)

    const locs = [...(await response.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])
    expect(locs).toEqual(
      everyLanguage(SITE_PAGES.filter(({ path }) => path !== "/subscribe")).map((path) =>
        `${site}${path}`
      ),
    )
  })

  it("keeps a page a mailed link opens out of search results", async () => {
    const { html } = await page("/unsubscribe")

    expect(html).toContain(`<meta name="robots" content="noindex, nofollow"`)
  })

  it("points robots.txt at the sitemap on the website's own origin", async () => {
    const response = await handler(new Request(`${site}/robots.txt`), info)

    expect(response.headers.get("content-type")).toBe("text/plain; charset=utf-8")
    expect(await response.text()).toContain(`Sitemap: ${site}/sitemap.xml`)
  })

  it("lists every public page in the sitemap at the website's own origin", async () => {
    const response = await handler(new Request(`${site}/sitemap.xml`), info)
    const xml = await response.text()

    expect(response.headers.get("content-type")).toBe("application/xml; charset=utf-8")
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1])
    // Every page is listed once, in English.
    expect(locs).toEqual(
      [
        "/",
        "/about",
        "/why-not-just-ai",
        "/work",
        "/tools",
        "/tools/air-quality-sensor",
        "/tools/caldav-mcp",
        "/tools/caldav-tasks-web",
        "/tools/dotfiles",
        "/tools/issuemill",
        "/tools/mig",
        "/tools/oko",
        "/tools/preact-components",
        "/tools/pursekin",
        "/tools/rostok",
        "/tools/seed",
        "/tools/toread-today",
        "/tools/ts-libs",
        "/tools/zond",
        "/work/connectful",
        "/work/sogroya",
        "/work/roley",
        "/work/smartlite",
        "/work/corecircle",
        "/work/foodrazor",
        "/work/truth-or-dare",
        "/work/gopingu",
        "/work/microwork",
        "/work/calltrack",
        "/work/sajari",
        "/work/code-review",
        "/book",
        "/catalog",
        "/catalog/strategy-call",
        "/catalog/codebase-health-audit",
        "/catalog/zero-to-production-saas-mvp",
        "/catalog/cto-advisory-retainer",
        "/how-i-work",
        "/infrastructure",
        "/saas-architecture-guide",
        "/subscribe",
        "/privacy",
      ]
        .map((path) => `${site}${path}`),
    )
  })

  it("dates every sitemap entry with the day its page last changed", async () => {
    const xml = await (await handler(new Request(`${site}/sitemap.xml`), info)).text()
    const lastmods = Object.fromEntries(
      [...xml.matchAll(/<loc>([^<]+)<\/loc>\n(?:\s*<lastmod>([^<]+)<\/lastmod>)?/g)]
        .map((match) => [match[1].slice(site.length), match[2]]),
    )

    expect(Object.values(lastmods)).not.toContain(undefined)
    expect(lastmods).toEqual({
      "/": "2026-12-19T00:00:00.000Z",
      "/about": "2026-12-20T00:00:00.000Z",
      "/saas-architecture-guide": "2027-01-02T00:00:00.000Z",
      "/why-not-just-ai": "2026-12-20T00:00:00.000Z",
      "/work": "2026-12-20T00:00:00.000Z",
      "/tools": "2026-12-31T00:00:00.000Z",
      "/work/connectful": "2026-12-20T00:00:00.000Z",
      "/work/sogroya": "2026-12-20T00:00:00.000Z",
      "/work/roley": "2026-12-20T00:00:00.000Z",
      "/work/smartlite": "2026-12-20T00:00:00.000Z",
      "/work/corecircle": "2026-12-20T00:00:00.000Z",
      "/work/foodrazor": "2026-12-20T00:00:00.000Z",
      "/work/truth-or-dare": "2026-12-20T00:00:00.000Z",
      "/work/gopingu": "2026-12-20T00:00:00.000Z",
      "/work/microwork": "2026-12-20T00:00:00.000Z",
      "/work/calltrack": "2026-12-20T00:00:00.000Z",
      "/work/sajari": "2026-12-20T00:00:00.000Z",
      "/work/code-review": "2026-12-20T00:00:00.000Z",
      "/tools/air-quality-sensor": "2026-12-31T00:00:00.000Z",
      "/tools/caldav-mcp": "2026-12-31T00:00:00.000Z",
      "/tools/caldav-tasks-web": "2026-12-31T00:00:00.000Z",
      "/tools/dotfiles": "2026-12-31T00:00:00.000Z",
      "/tools/issuemill": "2026-12-31T00:00:00.000Z",
      "/tools/mig": "2026-12-31T00:00:00.000Z",
      "/tools/oko": "2026-12-31T00:00:00.000Z",
      "/tools/preact-components": "2026-12-31T00:00:00.000Z",
      "/tools/pursekin": "2026-12-31T00:00:00.000Z",
      "/tools/rostok": "2026-12-31T00:00:00.000Z",
      "/tools/seed": "2026-12-31T00:00:00.000Z",
      "/tools/toread-today": "2026-12-31T00:00:00.000Z",
      "/tools/ts-libs": "2026-12-31T00:00:00.000Z",
      "/tools/zond": "2026-12-31T00:00:00.000Z",
      "/book": "2026-12-20T00:00:00.000Z",
      "/catalog": "2027-01-02T00:00:00.000Z",
      "/catalog/strategy-call": "2027-01-02T00:00:00.000Z",
      "/catalog/codebase-health-audit": "2027-01-02T00:00:00.000Z",
      "/catalog/zero-to-production-saas-mvp": "2027-01-02T00:00:00.000Z",
      "/catalog/cto-advisory-retainer": "2027-01-02T00:00:00.000Z",
      "/how-i-work": "2026-12-20T00:00:00.000Z",
      "/infrastructure": "2026-12-20T00:00:00.000Z",
      "/subscribe": "2026-10-30T00:00:00.000Z",
      "/privacy": "2026-12-20T00:00:00.000Z",
    })
  })

  it("draws no dated line on the home page", async () => {
    const { html: home } = await page("/")

    expect(home).not.toContain("page-hero-meta")
  })

  it("takes each page's title and description in the page list from the page's own head", async () => {
    for (const { path, title, description } of SITE_PAGES) {
      // The booking page's list entry is its head with a scheduler.
      const { html } = await page(path, path === "/book" ? withSchedule : handler)

      expect(metaContent(html, "description"), path).toBe(description)
      const shown = html.match(/<title>([^<]*)<\/title>/)![1].replaceAll("&#39;", "'")
        .replaceAll("&amp;", "&")
      expect(shown.startsWith(title), `${path}: ${shown}`).toBe(true)
    }
  })

  it("lists every public page in llms.txt with its title, address and description", async () => {
    const response = await handler(new Request(`${site}/llms.txt`), info)
    const text = await response.text()

    expect(response.headers.get("content-type")).toBe("text/plain; charset=utf-8")
    expect(text).toMatch(
      new RegExp(`^# ${SITE_NAME}\\n\\n> ${HOME_HEAD.description.slice(0, 40)}`),
    )
    for (const { path, title, description } of SITE_PAGES) {
      expect(text, path).toContain(`- [${title}](${site}${path}): ${description}\n`)
    }
    expect(text).toContain(`(${REPOSITORY_URL})`)
  })

  it("leaves the newsletter page out of llms.txt while subscriptions are off", async () => {
    const text = await (await withoutNewsletter(new Request(`${site}/llms.txt`), info)).text()

    expect(text).not.toContain(`${site}/subscribe)`)
    expect(text).toContain(`${site}/privacy)`)
  })

  it("names each AI search bot in robots.txt with the same rules as every other crawler", async () => {
    const text = await (await handler(new Request(`${site}/robots.txt`), info)).text()
    const rules = "Disallow: /subscribe/confirm\nDisallow: /unsubscribe\nAllow: /\n"

    const agents = [
      "*",
      "OAI-SearchBot",
      "PerplexityBot",
      "Claude-SearchBot",
      "ChatGPT-User",
      "Perplexity-User",
      "Claude-User",
      "GPTBot",
      "ClaudeBot",
      "anthropic-ai",
      "Google-Extended",
      "Applebot-Extended",
      "CCBot",
    ]
    for (const agent of agents) {
      expect(text, agent).toContain(`User-agent: ${agent}\n${rules}`)
    }
    expect(text).not.toMatch(/Disallow: \/\n/)
  })

  it("loads no tracker and no script of its own while analytics is off", async () => {
    for (const path of ["/", "/privacy"]) {
      const { html } = await page(path)
      expect(html, path).not.toContain("script.js")
      expect(html, path).not.toContain("/analytics.js")
    }
  })

  it("loads Umami's tracker, counting only on its own host and honouring Do Not Track, then its own events", async () => {
    const { html } = await page("/", withAnalytics)

    const tracker = html.match(/<script[^>]*src="https:\/\/stats\.example\.com\/script\.js"[^>]*>/)
      ?.[0]
    expect(tracker).toContain(`data-website-id="${UMAMI.websiteId}"`)
    expect(tracker).toContain(`data-domains="www.example.com"`)
    expect(tracker).toContain(`data-do-not-track="true"`)
    expect(tracker).toContain("defer")
    const own = html.match(/<script[^>]*src="\/analytics\.js"[^>]*>/)?.[0]
    // It is told nothing about an app or a repository: it counts no demo and no star.
    expect(own).not.toContain(`data-`)
    // Umami runs first: the website's events call the tracker it defines.
    expect(html.indexOf("stats.example.com/script.js")).toBeLessThan(html.indexOf("/analytics.js"))
  })

  it("leaves the tracker out of a page whose address carries a newsletter token", async () => {
    const { html } = await page("/unsubscribe?list=news&token=secret-token", withAnalytics)

    expect(html).not.toContain("script.js")
    expect(html).not.toContain("/analytics.js")
  })

  it("leaves the tracker out of the payment page, with or without a trailing slash, but not the privacy page", async () => {
    for (const path of ["/pay", "/pay/"]) {
      const { html } = await page(path, withAnalytics)
      expect(html, path).not.toContain("script.js")
      expect(html, path).not.toContain("/analytics.js")
    }
    expect((await page("/privacy", withAnalytics)).html).toContain("stats.example.com/script.js")
  })

  it("names the home page's Book buttons and the newsletter form for Umami", async () => {
    const { html } = await page("/", withAnalytics)
    const book = html.match(/<a[^>]*data-e2e="hero-book-call"[^>]*>/)?.[0]
    expect(book).toContain(`data-umami-event="book"`)
    expect(book).toContain(`data-umami-event-place="hero"`)
    expect(html.match(/<form[^>]*action="\/subscribe"[^>]*>/)?.[0]).toContain(
      `data-analytics-submit="newsletter-subscribe"`,
    )
  })

  it("shows the opt-out switch in the privacy page's analytics section, in the counted state, with analytics on or off", async () => {
    for (const app of [handler, withAnalytics]) {
      const { html } = await page("/privacy", app)

      const section = html.slice(html.indexOf(`Analytics and cookies`))
      expect(section).toContain(`data-analytics-opt-out`)
      expect(section).toContain(`Stop counting my visits`)
      expect(section).toContain(`Visits from this browser are counted.`)
    }
  })
})

describe("the payment page", () => {
  it("answers 200 with the old website's heading, title, description and canonical address, out of search", async () => {
    const { status, html } = await page("/pay")

    expect(status).toBe(200)
    expect(headingOne(html)).toBe("Choose Your Payment Method")
    expect(html).toContain(`<title>${PAY_HEAD.title}</title>`)
    expect(metaContent(html, "description")).toBe(PAY_HEAD.description)
    expect(html).toContain(`<link rel="canonical" href="${site}/pay"`)
    expect(metaContent(html, "robots")).toContain("noindex")
    expect(html).not.toContain(`hreflang=`)
  })

  it("shows the crypto addresses, the US bank account and the Stripe link, each copy button named for what it copies", async () => {
    const { html } = await page("/pay")

    for (
      const value of [
        "0xDC68c304B29a85360E364Faf8b828b77a1B8439C",
        "bc1qlp05rhq99uhu6anzkzymeedgjsee605hp25knl",
        "J5dXRN3Rip1TuadSf8zAui72HY7osVvaMJZ7xXPmkuQo",
        "NEATSOFT PTE. LTD.",
        "8331896611",
        "026073150",
        "026073008",
      ]
    ) expect(html, value).toContain(value)
    for (
      const name of [
        "Copy EVM address",
        "Copy Bitcoin address",
        "Copy Solana address",
        "Copy account number",
        "Copy bank address",
        "Copy ACH routing",
        "Copy ABA / Fedwire",
      ]
    ) expect(html, name).toContain(name)
    const stripe = html.match(/<a\b[^>]*>(?=Pay with Stripe)/)?.[0]
    expect(hrefOf(stripe)).toBe("https://buy.stripe.com/4gw171g4hcwC06IdQS")
    expect(stripe).toContain(`rel="noopener noreferrer"`)
    expect(html).toContain(
      "Outside the US: SWIFT, SEPA (EUR), Wise, Revolut or a Singapore account.",
    )
  })

  it("offers only the networks its address has", async () => {
    const text = linkText(element((await page("/pay")).html, "main") ?? "")

    expect(text).not.toMatch(/\btron\b/i)
    expect(text).not.toMatch(/any network/i)
    expect(text).toContain("ETH / Linea / Base / BNB / Polygon / OP / Arbitrum")
    expect(text).toContain(
      "Use only the networks listed above. Confirm with me after sending.",
    )
  })

  it("adds no Book call to action and no accent fill", async () => {
    const { html } = await page("/pay", withSchedule)

    expect(html).not.toContain("data-primary-book")
    expect(html).not.toContain(`data-e2e="hero-book-call"`)
  })

  it("describes the site's graph and a breadcrumb one step below the home page", async () => {
    const graph = jsonLdGraph((await page("/pay")).html)

    expect(graph.map((entity) => entity["@type"])).toEqual(
      expect.arrayContaining(["WebSite", "Person", "Organization"]),
    )
    expect(graph.find((entity) => entity["@type"] === "BreadcrumbList")?.itemListElement).toEqual([
      { "@type": "ListItem", position: 1, name: SITE_NAME, item: `${site}/` },
      { "@type": "ListItem", position: 2, name: "Payment", item: `${site}/pay` },
    ])
  })

  it("is in neither the sitemap, llms.txt nor the search index", async () => {
    for (const path of ["/sitemap.xml", "/llms.txt"]) {
      const { html: body } = await page(path)

      expect(body, path).not.toContain(`${site}/pay`)
    }
    expect(SITE_PAGES.map(({ path }) => path)).not.toContain("/pay")
  })
})

describe("the privacy page", () => {
  it("answers 200 with the old website's heading, title, description and sections, and is indexed", async () => {
    const { status, html } = await page("/privacy")

    expect(status).toBe(200)
    expect(headingOne(html)).toBe("Privacy")
    expect(html).toContain(`<title>${PRIVACY_HEAD.title}</title>`)
    expect(metaContent(html, "description")).toBe(PRIVACY_HEAD.description)
    expect(html).not.toContain(`noindex`)
    expect(html).toContain(`<link rel="canonical" href="${site}/privacy"`)
    const headings = [...element(html, "main")!.matchAll(/<h2[^>]*>([^<]*)<\/h2>/g)].map((match) =>
      match[1]
    )
    expect(headings).toEqual([
      "The brief form",
      "The newsletter",
      "How long things are kept",
      "Analytics and cookies",
      "What your browser does",
      "Cloudflare and the booking calendar",
      "Abuse limits",
      "Questions",
    ])
  })

  it("says nothing of Seed's own policy or its notice to adapt it", async () => {
    const { html } = await page("/privacy")

    expect(html).not.toContain("A starting point, not legal advice")
    expect(html).not.toContain("Download my data")
  })

  it("describes the site's graph and a breadcrumb one step below the home page", async () => {
    const graph = jsonLdGraph((await page("/privacy")).html)

    const types = graph.map((entity) => entity["@type"])
    expect(types).toEqual(expect.arrayContaining(["WebSite", "Person", "Organization"]))
    expect(graph.find((entity) => entity["@type"] === "BreadcrumbList")?.itemListElement).toEqual([
      { "@type": "ListItem", position: 1, name: SITE_NAME, item: `${site}/` },
      { "@type": "ListItem", position: 2, name: "Privacy", item: `${site}/privacy` },
    ])
  })
})
