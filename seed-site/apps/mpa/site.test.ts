import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { HONEYPOT_FIELD_NAME } from "@spy4x/platform/universal/honeypot"
import { App, asset } from "@spy4x/preact-server"
import AppWrapper from "./routes/_app.tsx"
import Layout from "./routes/_layout.tsx"
import About from "./routes/[[lang]]/about.tsx"
import WhyNotJustAi from "./routes/[[lang]]/why-not-just-ai.tsx"
import HowIWork from "./routes/[[lang]]/how-i-work.tsx"
import Infrastructure from "./routes/[[lang]]/infrastructure.tsx"
import Book from "./routes/[[lang]]/book.tsx"
import Home, { HOME_HEAD } from "./routes/index.tsx"
import Work from "./routes/work/index.tsx"
import Tools from "./routes/tools/index.tsx"
import Pay, { PAY_HEAD } from "./routes/[[lang]]/pay.tsx"
import Privacy, { PRIVACY_HEAD } from "./routes/[[lang]]/privacy.tsx"
import Terms, { TERMS_HEAD } from "./routes/[[lang]]/terms.tsx"
import ApiDocs, { handler as apiDocs } from "./routes/[[lang]]/docs/api.tsx"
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
import TsLibs from "./routes/tools/ts-libs.tsx"
import Dotfiles from "./routes/tools/dotfiles.tsx"
import Zond from "./routes/tools/zond.tsx"
import DocsIndex from "./routes/[[lang]]/docs/index.tsx"
import { handler as doc } from "./routes/[[lang]]/docs/[slug].tsx"
import { handler as changelog } from "./routes/[[lang]]/changelog.tsx"
import { handler as changelogFeed } from "./routes/changelog.xml.ts"
import { handler as robots } from "./routes/robots.txt.ts"
import { handler as subscribe } from "./routes/[[lang]]/subscribe/index.ts"
import { handler as theme } from "./routes/theme.js.ts"
import { handler as sitemap } from "./routes/sitemap.xml.ts"
import { handler as llms } from "./routes/llms.txt.ts"
import { handler as llmsFull } from "./routes/llms-full.txt.ts"
import { handler as unsubscribe } from "./routes/[[lang]]/unsubscribe.ts"
import { pageMiddleware } from "./middleware.ts"
// Seed's own site: see docs/start-a-product.md
import { OG_IMAGES, ogImageAlt, type OgImageKey, REPOSITORY_URL } from "./site.tsx"
import { OG_CARDS } from "./screenshots/og-cards.ts"
import { SITE_PAGES, type SitePage } from "./pages.ts"
import { DOC_SLUGS, DOCS_INDEX, PUBLISHED_DOCS, PUBLISHED_GUIDES, readDoc } from "./docs-site.ts"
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
const spa = config.apiOrigin
const info = {
  remoteAddr: { transport: "tcp", hostname: "192.0.2.7", port: 4000 },
  completed: Promise.resolve(),
} as Deno.ServeHandlerInfo<Deno.NetAddr>

const neverCalled = () => Promise.reject(new Error("the website called the API"))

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
    .route("/work", { component: view(Work) })
    .route("/tools", { component: view(Tools) })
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
    .route("/tools/ts-libs", { component: view(TsLibs) })
    .route("/tools/dotfiles", { component: view(Dotfiles) })
    .route("/tools/zond", { component: view(Zond) })
    .route("/tools/:slug", { handler: toolHandler })
    .route("/privacy", { component: view(Privacy) })
    .route("{/:lang}?/book", { component: view(Book) })
    .route("{/:lang}?/pay", { component: view(Pay) })
    .route("{/:lang}?/docs/api", { component: view(ApiDocs), handler: apiDocs })
    .route("/docs", { component: view(DocsIndex) })
    .get("/docs/:slug", doc.GET!)
    .get("/:lang/docs/:slug", doc.GET!)
    .get("/changelog", changelog.GET!)
    .get("/changelog.xml", changelogFeed.GET!)
    .route("/terms", { component: view(Terms) })
    .get("/subscribe", subscribe.GET!)
    .get("/robots.txt", robots.GET!)
    .get("/theme.js", theme.GET!)
    .get("/sitemap.xml", sitemap.GET!)
    .get("/llms.txt", llms.GET!)
    .get("/llms-full.txt", llmsFull.GET!)
    .get("/unsubscribe", unsubscribe.GET!)
    .handler()
}
const handler = siteWith(() => true)
/** The same website while the API takes no subscriptions. */
const withoutNewsletter = siteWith(() => false)
/** The same website of a product that turns the notes example off (`NOTES=false`). */
const withoutNotes = siteWith(() => true, { ...config, notes: false })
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

/**
 * The first published guide that links to another one in its own folder, the guide it links to
 * and the link as written: the guide tests read them from the list, never a guide by name.
 */
const LINKING = (() => {
  const folder = (file: string) => file.slice(0, file.lastIndexOf(`/`) + 1)
  for (const from of PUBLISHED_GUIDES) {
    for (const to of PUBLISHED_GUIDES) {
      const link = to.file.slice(folder(to.file).length)
      if (to !== from && folder(to.file) === folder(from.file) && from.text.includes(`](${link}`)) {
        return { from, to, link }
      }
    }
  }
  throw new Error(`no published guide links to another one in its folder`)
})()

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

  it("keeps every title within 60 characters, a tool page within 70, and naming the site once, a case page at most once, and every description within 155", async () => {
    for (const { path } of SITE_PAGES) {
      const { html } = await page(path)
      const title = html.match(/<title>([^<]*)<\/title>/)![1].replaceAll("&#39;", "'").replaceAll(
        "&amp;",
        "&",
      )
      const description = metaContent(html, "description")!

      // A tool page keeps the live site's title, which search engines already list.
      const most = path.startsWith("/tools/") ? 70 : 60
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

  it("fills the header's demo button on every page, since the home page's hero has none", async () => {
    for (const path of ["/", "/terms"]) {
      const { html } = await page(path)
      const button = html.match(/<a\b[^>]*data-e2e="site-try-demo"[^>]*>/)?.[0]

      expect(button, path).toContain("bg-primary-fill")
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

  it("leads the header to every section of the site and the demo, and keeps sign-in in the footer", async () => {
    const { html } = await page("/")
    const header = element(html, "header")!
    const footer = element(html, "footer")!

    const nav = [...header.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/g)]
      .map((match) => [linkText(match[1]), hrefOf(match[0])])
    expect(nav).toEqual(expect.arrayContaining([
      ["Docs", "/docs"],
      ["GitHub", REPOSITORY_URL],
      ["Try the live demo", `${spa}/try`],
    ]))
    expect(linkNamed(header, "Sign in")).toBeUndefined()
    expect(hrefOf(linkNamed(footer, "Sign in"))).toBe(`${spa}/sign-in`)
    expect(header).not.toContain(`href="${site}/sign-`)
  })

  it("marks the header's Docs as the current page on the docs index, and as its section on every guide", async () => {
    const pages = [["/docs", "Docs", "page"], [`/docs/${DOC_SLUGS[0]}`, "Docs", "true"], [
      `/docs/${LINKING.from.slug}`,
      "Docs",
      "true",
    ]]
    for (const [path, docs, current] of pages) {
      const header = element((await page(path)).html, "header")!
      expect(linkNamed(header, docs), path).toContain(`aria-current="${current}"`)
    }
    const header = element((await page("/privacy")).html, "header")!
    expect(linkNamed(header, "Docs")).not.toContain(`aria-current`)
  })

  it("describes the home card with the words drawn on it", () => {
    const card = OG_CARDS.find((card) => card.file === "home")!

    expect(OG_IMAGES.home).toEqual({ headline: card.title, line: card.sub })
    expect(ogImageAlt("home")).toBe(`${card.title}. ${card.sub}.`)
  })

  const ogCards: [string, OgImageKey][] = [
    ["/", "home"],
    ["/subscribe", "subscribe"],
    ["/privacy", "home"],
    ["/terms", "home"],
  ]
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
    // The guides are the repository's docs, written for developers and shown as they are: Stripe's
    // "seats" and the "second factor" of the code are their words.
    // The home, about, why not just AI, how I work, work and client project pages are the author's
    // own, about his team and services, not the app.
    for (
      const { path } of SITE_PAGES.filter(({ path }) =>
        path !== "/" && path !== "/about" && path !== "/why-not-just-ai" &&
        path !== "/how-i-work" && !path.startsWith("/work") && path !== "/infrastructure" &&
        path !== "/privacy" && path !== "/book" && path !== "/tools" && !path.startsWith("/docs/")
      )
    ) {
      const { html } = await page(path)
      // What a reader hears or a crawler reads: the text, and the alt, title, label and meta words.
      const words = [...html.matchAll(/\b(?:alt|title|aria-label|content)="([^"]*)"/g)]
        .map((match) => match[1])
      const text = [html.replace(/<[^>]+>/g, " "), ...words].join(" ")
        .replace(/\s+/g, " ")

      expect(text, path).not.toMatch(/second factor/i)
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

  it("says where About Anton goes from the footer", async () => {
    const footer = element((await page("/")).html, "footer")!

    expect(hrefOf(linkNamed(footer, "About Anton (opens antonshubin.com)"))).toBe(
      "https://antonshubin.com",
    )
    expect(linkNamed(footer, "Hire me")).toBeUndefined()
  })

  it("describes Seed as one product, with one id that the pages about it point at", async () => {
    const projectIds = new Set<string>()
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
      // The infrastructure page mentions the tool pages' nodes, which come with the tools pages.
      if (path === "/infrastructure") {
        for (const id of referenced) if (id.endsWith(`#tool`)) defined.add(id)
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

  it("describes a legal page as a page of the site, one step below the home page", async () => {
    for (const [path, name] of [["/terms", "Terms"]]) {
      const graph = jsonLdGraph((await page(path)).html)

      const webPage = graph.find((entity) => entity["@type"] === "WebPage")
      expect(webPage, path).toMatchObject({
        url: `${site}${path}`,
        isPartOf: { "@id": `${site}/#website` },
      })
      const crumbs = graph.find((entity) => entity["@type"] === "BreadcrumbList")
      expect(crumbs?.itemListElement, path).toEqual([
        { "@type": "ListItem", position: 1, name: SITE_NAME, item: `${site}/` },
        { "@type": "ListItem", position: 2, name, item: `${site}${path}` },
      ])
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

  it("shows the API reference from docs/token-api.md, with its sections and no second docs link in the footer", async () => {
    const { status, html } = await page("/docs/api")

    expect(status).toBe(200)
    expect(headingOne(html)).toBe("API reference")
    expect(html).toContain(`<h2 id="quick-start">Quick start</h2>`)
    expect(hrefOf(linkNamed(html, "Quick start"))).toBe("#quick-start")
    expect(linkNamed(html, "API docs")).toBeUndefined()
    expect(hrefOf(linkNamed(html, "docs/token-api.md"))).toBe(
      `${REPOSITORY_URL}/blob/main/docs/token-api.md`,
    )
    expect(hrefOf(linkNamed(html, "Connect an AI assistant ↗ (on GitHub)"))).toBe(
      `${REPOSITORY_URL}/blob/main/docs/mcp.md`,
    )
  })

  it("links a guide's Markdown twin from its head, with no other page doing so", async () => {
    const slug = PUBLISHED_GUIDES[0].slug
    const link = `<link rel="alternate" type="text/markdown" href="${site}/docs/${slug}.md"`
    expect((await page(`/docs/${slug}`)).html).toContain(link)
    expect((await page(`/docs`)).html).not.toContain(`text/markdown`)
  })

  describe("the Markdown twin of a guide", () => {
    const guide = PUBLISHED_GUIDES.find(({ slug }) => slug === `ai-agents`)!

    for (const path of [`/docs/ai-agents.md`]) {
      it(`answers ${path} with the guide's file text as text/markdown`, async () => {
        const response = await handler(new Request(`${site}${path}`), info)

        expect(response.status).toBe(200)
        expect(response.headers.get(`content-type`)).toBe(`text/markdown; charset=utf-8`)
        expect(await response.text()).toBe(guide.text)
      })
    }

    it("still draws the page at /docs/ai-agents", async () => {
      const response = await handler(new Request(`${site}/docs/ai-agents`), info)

      expect(response.status).toBe(200)
      expect(response.headers.get(`content-type`)).toContain(`text/html`)
    })

    for (const path of [`/docs/handoff.md`, `/docs/nope.md`, `/docs/ai-agents.md.md`]) {
      it(`answers 404 for ${path}, with the guide's 404 page`, async () => {
        const { status, html } = await page(path)

        expect(status).toBe(404)
        expect(headingOne(html)).toBe("This doc isn't here")
      })
    }
  })

  it("holds every published guide's text in /llms-full.txt, in reading order", async () => {
    const response = await handler(new Request(`${site}/llms-full.txt`), info)
    const text = await response.text()

    expect(response.status).toBe(200)
    expect(response.headers.get(`content-type`)).toBe(`text/plain; charset=utf-8`)
    let from = 0
    for (const { slug, text: guide } of PUBLISHED_GUIDES) {
      const at = text.indexOf(guide, from)
      expect(at, slug).toBeGreaterThanOrEqual(from)
      from = at + guide.length
    }
  })

  it("dates each page's WebPage in its structured data with the day its sitemap entry carries", async () => {
    for (
      const { path, updated } of SITE_PAGES.filter(({ path }) =>
        ["/terms", "/docs/api"].includes(path)
      )
    ) {
      const webPage = jsonLdGraph((await page(path)).html).find((entity) =>
        isType(entity, "WebPage")
      )

      expect(webPage, path).toMatchObject({
        "@id": `${site}${path}#webpage`,
        url: `${site}${path}`,
        dateModified: updated,
      })
    }
  })

  it("leads /docs with the list's first guide and words, then every published guide and the API reference under its group", async () => {
    const { status, html } = await page("/docs")

    expect(status).toBe(200)
    expect(headingOne(html)).toBe(`${SITE_NAME} docs`)
    expect(html).toContain(`<title>${DOCS_INDEX.title}`)
    const intro = /<header[\s\S]*?<p class="text-lg[^>]*>([\s\S]*?)<\/p>/.exec(html)![1]
    const parts = DOCS_INDEX.intro.split("`")
    expect(intro.replace(/<[^>]+>/g, "")).toBe(parts.join(""))
    for (const code of parts.filter((_, index) => index % 2)) {
      expect(intro).toMatch(new RegExp(`<code\\s+dir="ltr">${code}</code>`))
    }
    const groups = [...html.matchAll(/<h2 id="docs-[^"]*"[^>]*>([\s\S]*?)<\/h2>/g)]
      .map((m) => linkText(m[1]))
    expect(groups).toEqual([`New to ${SITE_NAME}?`, ...PUBLISHED_DOCS.map(({ title }) => title)])
    const [firstSlug, secondSlug] = DOC_SLUGS
    const first = /<section[^>]*data-e2e="docs-first"[\s\S]*?<\/section>/.exec(html)![0]
    expect(hrefOf(linkNamed(first, readDoc(firstSlug, (path) => path)!.title)))
      .toBe(`/docs/${firstSlug}`)
    expect(html.indexOf(`href="/docs/${firstSlug}"`)).toBeLessThan(
      html.indexOf(`href="/docs/${secondSlug}"`),
    )
    for (const slug of DOC_SLUGS) expect(html, slug).toContain(`href="/docs/${slug}"`)
    expect(html).toMatch(/<a href="\/docs\/api"[^>]*><span[^>]*>API reference<\/span>/)
  })

  it("answers the API reference with the site's 404 in every language while the notes are off", async () => {
    expect((await page("/de/docs/api")).status).toBe(200)
    for (const path of ["/docs/api", "/de/docs/api"]) {
      const { status, html } = await page(path, withoutNotes)

      expect(status, path).toBe(404)
      expect(html, path).not.toContain(`<h2 id="quick-start">`)
      expect(html, path).toContain(`<footer`)
    }
  })

  it("links the API reference from no footer and no docs card while the notes are off", async () => {
    for (const path of ["/", "/privacy", "/docs", `/de/docs/${LINKING.from.slug}`]) {
      const { status, html } = await page(path, withoutNotes)

      expect(status, path).toBe(200)
      expect(html, path).toMatch(/href="(?:\/de)?\/docs"/)
      expect(html, path).not.toMatch(/href="(?:\/[a-z]{2})?\/docs\/api[#"]/)
    }
    const { html } = await page("/docs", withoutNotes)
    expect(html).not.toContain(`API reference`)
  })

  it("draws a guide with its trail, its TechArticle and its links pointed at the website", async () => {
    const { from, to, link } = LINKING
    const { status, html } = await page(`/docs/${from.slug}`)

    expect(status).toBe(200)
    const title = readDoc(from.slug, (path) => path)!.title
    expect(headingOne(html)).toBe(title)
    expect(html).toContain(`<link rel="canonical" href="${site}/docs/${from.slug}"`)
    const article = jsonLdGraph(html).find((entity) => isType(entity, "TechArticle"))
    expect(article?.headline).toBe(title)
    expect(html).toMatch(new RegExp(`href="/docs/${to.slug}[#"]`))
    expect(html).not.toContain(`href="${link}`)
    expect(html).not.toContain("Also on the website")
  })

  it("draws a guide at its English address, with no language banner", async () => {
    const { from, to } = LINKING
    const { status, html } = await page(`/docs/${from.slug}`)

    expect(status).toBe(200)
    expect(html).not.toContain(`data-e2e="english-only"`)
    expect(html).toContain(`<link rel="canonical" href="${site}/docs/${from.slug}"`)
    expect(html).toMatch(new RegExp(`href="/docs/${to.slug}[#"]`))
  })

  it("answers 404 for an internal doc, as for an unknown one, with the way to the docs", async () => {
    for (const path of ["/docs/handoff", "/docs/no-such-doc"]) {
      const { status, html } = await page(path)

      expect(status, path).toBe(404)
      expect(headingOne(html), path).toBe("This doc isn't here")
      expect(html, path).toContain(`href="/docs"`)
      expect(html, path).toContain(`name="robots" content="noindex`)
    }
  })

  it(`names the canonical address of a missing doc and draws no language links (#1475)`, async () => {
    const { status, html } = await page(`/docs/no-such-xyz`)

    expect(status).toBe(404)
    expect(html).toContain(`<link rel="canonical" href="${site}/docs/no-such-xyz"`)
    expect(html).not.toMatch(/<a [^>]*hreflang=/)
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

  it("shows the changelog's empty state when the build read no history", async () => {
    const { status, html } = await page("/changelog")

    expect(status).toBe(200)
    expect(html).toContain(`data-e2e="changelog-empty"`)
    expect(html).toMatch(
      /<link rel="alternate" type="application\/rss\+xml"[^>]*href="https:\/\/www\.example\.com\/changelog\.xml"/,
    )
  })

  it("serves the changelog feed as RSS, and names it in robots.txt", async () => {
    const response = await handler(new Request(`${site}/changelog.xml`), info)
    const xml = await response.text()

    expect(response.status).toBe(200)
    expect(response.headers.get("content-type")).toBe("application/rss+xml; charset=utf-8")
    expect(xml).toMatch(/^<\?xml[^>]*\?>\s*<rss version="2.0"/)
    expect(xml).toContain(`<link>${site}/changelog</link>`)
    const robots = await (await handler(new Request(`${site}/robots.txt`), info)).text()
    expect(robots).toContain(`# Changelog feed: ${site}/changelog.xml`)
  })

  it("links the docs and the changelog from every page's footer", async () => {
    const footer = element((await page("/")).html, "footer")!

    expect(hrefOf(linkNamed(footer, "Docs"))).toBe("/docs")
    expect(hrefOf(linkNamed(footer, "Changelog"))).toBe("/changelog")
  })

  it("never announces a footer link to a part of a page as the current page", async () => {
    for (const [path, prefix] of [[`/`, `#`], [`/privacy`, `/#`]]) {
      const { html } = await page(path)
      const footer = element(html, `footer`)!
      const anchors = [...footer.matchAll(/<a\b[^>]*href="[^"]*#[^"]*"[^>]*>/g)].map((m) => m[0])
      expect(anchors.map(hrefOf), path).toEqual([`${prefix}quick-start`])
      for (const anchor of anchors) expect(anchor, path).not.toContain(`aria-current="page"`)
    }
  })

  for (const [path, title] of [["/terms", "Terms"]]) {
    it(`answers ${path} with its heading, a notice to adapt it and its canonical address`, async () => {
      const { status, html } = await page(path)

      expect(status).toBe(200)
      expect(headingOne(html)).toBe(title)
      expect(html).toContain("A starting point, not legal advice")
      expect(html).toContain(`<link rel="canonical" href="${site}${path}"`)
    })
  }

  it("links both legal pages and posts the footer's newsletter form to /subscribe", async () => {
    const { html } = await page("/privacy")

    expect(hrefOf(linkNamed(html, "Privacy"))).toBe("/privacy")
    expect(hrefOf(linkNamed(html, "Terms"))).toBe("/terms")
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
    for (const path of ["/", "/privacy", "/terms"]) {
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

  it("leaves the API reference out of the sitemap while the notes are off", async () => {
    const response = await withoutNotes(new Request(`${site}/sitemap.xml`), info)

    const locs = [...(await response.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])
    expect(locs).toEqual(
      everyLanguage(SITE_PAGES.filter(({ path }) => path !== "/docs/api")).map((path) =>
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
        "/how-i-work",
        "/infrastructure",
        "/docs/api",
        "/docs",
        ...DOC_SLUGS.map((slug) => `/docs/${slug}`),
        "/changelog",
        "/subscribe",
        "/privacy",
        "/terms",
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
      "/tools/toread-today": "2026-12-31T00:00:00.000Z",
      "/tools/ts-libs": "2026-12-31T00:00:00.000Z",
      "/tools/zond": "2026-12-31T00:00:00.000Z",
      "/book": "2026-12-20T00:00:00.000Z",
      "/how-i-work": "2026-12-20T00:00:00.000Z",
      "/infrastructure": "2026-12-20T00:00:00.000Z",
      "/docs/api": "2026-12-25T00:00:00.000Z",
      // With no history to read, as under `deno test`, the guides and the changelog carry the day
      // they were first published.
      "/docs": "2026-11-01T00:00:00.000Z",
      ...Object.fromEntries(DOC_SLUGS.map((slug) => [`/docs/${slug}`, "2026-11-01T00:00:00.000Z"])),
      "/changelog": "2026-11-01T00:00:00.000Z",
      "/subscribe": "2026-10-30T00:00:00.000Z",
      "/privacy": "2026-12-20T00:00:00.000Z",
      "/terms": "2026-10-21T00:00:00.000Z",
    })
  })

  it("marks every link to the app's /try outside the footer nofollow, since opening it makes an account", async () => {
    for (const path of ["/", "/privacy"]) {
      const { html } = await page(path)
      const outsideFooter = html.slice(0, html.indexOf("<footer"))
      const links = [...outsideFooter.matchAll(/<a\b[^>]*>/g)].map((match) => match[0])
        .filter((tag) => hrefOf(tag) === `${spa}/try`)
      expect(links.length, path).toBeGreaterThan(0)
      for (const tag of links) expect(tag, path).toMatch(/\brel="nofollow"/)
    }
  })

  it("shows on each legal page the same day its sitemap entry carries", async () => {
    const day = new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "UTC" })
    for (const [path, updated] of [["/terms", TERMS_HEAD.updated]]) {
      const { html } = await page(path)

      expect(html, path).toContain(`Last updated ${day.format(new Date(`${updated}T00:00:00Z`))}`)
    }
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
    expect(text).toContain(`${site}/terms)`)
  })

  it("leaves the API reference out of llms.txt while the notes are off", async () => {
    const text = await (await withoutNotes(new Request(`${site}/llms.txt`), info)).text()

    expect(text).not.toContain(`${site}/docs/api)`)
    expect(text).toContain(`${site}/docs/${DOC_SLUGS[0]})`)
    expect(text).toContain(`${site}/terms)`)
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
    expect(own).toContain(`data-spa-origin="${spa}"`)
    expect(own).toContain(`data-repository="${REPOSITORY_URL}"`)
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

  it("names the demo link of the header, the home page's Book buttons and the newsletter form for Umami", async () => {
    const { html } = await page("/", withAnalytics)

    const tryDemo = html.match(/<a[^>]*data-e2e="site-try-demo"[^>]*>/)?.[0]
    expect(tryDemo).toContain(`data-umami-event="try-demo"`)
    expect(tryDemo).toContain(`data-umami-event-from="header"`)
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

describe("a demo on its own host (DEMO_ORIGIN)", () => {
  const demo = "https://demo.example.com"
  const withDemo = siteWith(() => true, { ...config, demoOrigin: demo })

  /** Every link to a `/try`, on any host, of the home page. */
  async function tryLinks(app: typeof handler): Promise<string[]> {
    const hrefs: string[] = []
    for (const path of ["/"]) {
      const { html } = await page(path, app)
      for (const [tag] of html.matchAll(/<a\b[^>]*>/g)) {
        const href = hrefOf(tag)?.replaceAll("&amp;", "&")
        if (href && new URL(href, site).pathname === "/try") hrefs.push(href)
      }
    }
    return hrefs
  }

  it("sends the header's and the footer's try links to the demo", async () => {
    const { html } = await page("/", withDemo)
    expect(hrefOf(html.match(/<a[^>]*data-e2e="site-try-demo"[^>]*>/)?.[0])).toBe(`${demo}/try`)
    const footer = html.slice(html.indexOf("<footer"))
    expect(hrefOf(linkNamed(footer, "Try the live demo"))).toBe(`${demo}/try`)

    const links = await tryLinks(withDemo)
    for (const href of links) expect(href).toMatch(new RegExp(`^${demo}/try(\\?|$)`))
  })

  it("keeps sign-in and sign-up on the app, since accounts live there", async () => {
    const { html } = await page("/", withDemo)
    expect(html).toContain(`href="${spa}/sign-in"`)
    expect(html).not.toContain(`href="${demo}/sign-in"`)
  })

  it("keeps every try link on the app's own /try while DEMO_ORIGIN is empty", async () => {
    const links = await tryLinks(handler)
    expect(links).toContain(`${spa}/try`)
    for (const href of links) expect(href).toMatch(new RegExp(`^${spa}/try(\\?|$)`))
  })

  it("tells the analytics script the demo's origin, so a click on a try link counts as try-demo", async () => {
    const app = siteWith(() => true, { ...config, demoOrigin: demo, analytics: UMAMI })
    const { html } = await page("/", app)
    expect(html.match(/<script[^>]*src="\/analytics\.js"[^>]*>/)?.[0]).toContain(
      `data-demo-origin="${demo}"`,
    )
  })
})
