// Guards the tool pages (#189) against the built site (the /tools hub has its
// own test, test/tools/hub.test.ts): each page has one H1, the CI status
// from the committed snapshot, a pinned install (or an honest "not yet"),
// a PNG preview, and the sitemap and llms files list the tools from the
// registry. Asserts structure and short phrases, never prose.
import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import { type Site, startSite } from "./harness.ts"
import {
  copyButtonNames,
  count,
  jsonLd,
  pageBody,
  visibleText,
} from "./html.ts"
import { ciUrl, tool, toolLicence, tools } from "../lib/tools.ts"
import { tsLibsPackages } from "../lib/ts-libs.ts"
import { ciReading, repoSnapshot } from "../lib/github-snapshot.ts"
import { summaryAfterLede } from "../components/tool-frame/tool-page.ts"

/**
 * True when the tool has its own route (`routes/tools/<slug>.tsx`, #454). Only
 * `hasDefaultMiddle` uses it: such a route may still render `DefaultMiddle`, so
 * a test never skips the default middle's parts on this alone.
 */
function hasCustomPage(slug: string): boolean {
  try {
    return Deno.statSync(`routes/tools/${slug}.tsx`).isFile
  } catch (error) {
    if (error instanceof Deno.errors.NotFound) return false
    throw error
  }
}

/** Whether a tool's page renders the default middle: no route of its own, or one that renders `DefaultMiddle`. */
function hasDefaultMiddle(slug: string): boolean {
  return !hasCustomPage(slug) ||
    Deno.readTextFileSync(`routes/tools/${slug}.tsx`).includes("<DefaultMiddle")
}

/** Registers a test that gets a running copy of the built site and always stops it. */
function siteTest(name: string, fn: (site: Site) => Promise<void>) {
  Deno.test(name, async () => {
    const site = await startSite()
    try {
      await fn(site)
    } finally {
      await site.stop()
    }
  })
}

siteTest(
  "every tool page has exactly one h1 with its workflow name, headline or name and job",
  async (site) => {
    for (const t of tools) {
      const html = await site.html(`/tools/${t.slug}`)
      const h1s = [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/g)]
      assertEquals(h1s.length, 1, t.slug)
      assertEquals(
        visibleText(h1s[0][1]),
        t.kind === "workflow" ? t.name : t.headline ?? `${t.name}: ${t.job}`,
        t.slug,
      )
    }
  },
)

siteTest(
  "every CI pill reads the status recorded in the snapshot",
  async (site) => {
    for (const path of tools.map((t) => `/tools/${t.slug}`)) {
      const html = await site.html(path)
      const pills = [
        ...html.matchAll(/<a[^>]*data-ci-status="[^"]*"[^>]*>([\s\S]*?)<\/a>/g),
      ]
        .map((m) => visibleText(m[1]))
      const withCi = [tool(path.slice(7))].filter((t) => t.ci)
      const expected = withCi.map((t) =>
        `CI ${ciReading(repoSnapshot(t.repo!).ci).word}`
      )
      assertEquals(pills, expected, path)
    }
  },
)

siteTest(
  "every CI pill links the tool's repository on Woodpecker, not one pipeline",
  async (site) => {
    for (const t of tools.filter((t) => t.ci)) {
      for (const path of [`/tools/${t.slug}`]) {
        const html = await site.html(path)
        const hrefs = [
          ...html.matchAll(/<a[^>]*href="([^"]*)"[^>]*data-ci-status=/g),
        ]
          .map((m) => m[1])
        assert(
          hrefs.includes(ciUrl(t)!),
          `${path}: no CI pill links ${ciUrl(t)}`,
        )
        assert(
          !hrefs.some((h) => h.includes("/pipeline/")),
          `${path}: a CI pill links one pipeline`,
        )
      }
    }
  },
)

siteTest(
  "an unpublished tool's version reads as publishing on the fact card",
  async (site) => {
    for (const t of tools.filter((t) => t.registry)) {
      const page = await site.html(`/tools/${t.slug}`)
      const cardVersion = visibleText(
        page.match(/<span data-version[^>]*>([\s\S]*?)<\/span>/)![1],
      )
      const { version, name, published } = t.registry!
      if (published) {
        assertEquals(cardVersion, version, t.slug)
      } else {
        assertEquals(cardVersion, `${version}, publishing to ${name}`, t.slug)
      }
    }
  },
)

siteTest(
  "an install command gets a copy button only once it is on its registry",
  async (site) => {
    for (const t of tools.filter((t) => t.registry)) {
      const html = await site.html(`/tools/${t.slug}`)
      assert(
        // ts-libs shows one `deno add` line per package, checked in test/tools/ts-libs.test.ts.
        t.slug === `ts-libs` ||
          html.replaceAll(/<wbr\s*\/?>|<\/?span[^>]*>/g, "").includes(
            t.registry!.install,
          ),
        `${t.slug} shows no install command`,
      )
      const copyButtons = count(html, /aria-label="Copy the install command/g)
      if (t.registry!.published) {
        assert(
          copyButtons > 0,
          `${t.slug} is published but has no copy button`,
        )
        assertEquals(count(html, /data-install="not-yet"/g), 0, t.slug)
      } else {
        assertEquals(
          copyButtons,
          0,
          `${t.slug} offers to copy a command that cannot work yet`,
        )
        assert(visibleText(html).includes("Not yet available"), t.slug)
      }
    }
  },
)

siteTest(
  "every tool page points og:image at its own served PNG preview",
  async (site) => {
    for (const t of tools) {
      const html = await site.html(`/tools/${t.slug}`)
      const image = html.match(
        /<meta[^>]*property="og:image"[^>]*content="([^"]+)"/,
      )?.[1]
      assertEquals(image, `https://antonshubin.com/img/og/tools/${t.slug}.png`)
      const res = await site.get(new URL(image!).pathname)
      await res.body?.cancel()
      assertEquals(res.status, 200, `${t.slug}: preview PNG is not served`)
    }
  },
)

for (
  const { slug, name, url, website } of [
    {
      slug: "seed",
      name: "Seed",
      url: "https://app.seedsaas.com",
      website: "https://seedsaas.com",
    },
    { slug: "rostok", name: "rostok", url: undefined },
  ]
) {
  siteTest(
    `${name} has one SoftwareApplication with its developer category and live URL only when available`,
    async (site) => {
      const nodes = jsonLd(await site.html(`/tools/${slug}`)) as Record<
        string,
        unknown
      >[]
      const apps = nodes.filter((n) => n["@type"] === "SoftwareApplication")
      assertEquals(apps.length, 1, `${slug}: app count`)
      const [app] = apps
      assertEquals(app["@id"], `https://antonshubin.com/tools/${slug}#app`)
      assertEquals(app.name, name)
      assertEquals(app.description, tool(slug).summary)
      assertEquals(app.applicationCategory, "DeveloperApplication")
      assertEquals(app.url, url)
      assertEquals(app.sameAs, website ? [website] : undefined)
    },
  )
}

siteTest(
  "a tool page carries SoftwareSourceCode for its repo, SoftwareApplication for a runnable tool, and no rating, review or offer",
  async (site) => {
    for (const t of tools) {
      const nodes = jsonLd(await site.html(`/tools/${t.slug}`)) as Record<
        string,
        unknown
      >[]
      const code = nodes.find((n) => n["@type"] === "SoftwareSourceCode")
      const app = nodes.find((n) => n["@type"] === "SoftwareApplication")
      assertEquals(Boolean(code), Boolean(t.repo), `${t.slug}: code node`)
      if (code) {
        assertEquals(code.codeRepository, `https://github.com/${t.repo}`)
        assertEquals(
          "version" in code,
          t.registry?.published ?? false,
          `${t.slug}: version`,
        )
        assertEquals(
          code.programmingLanguage,
          t.programmingLanguage,
          `${t.slug}: programmingLanguage`,
        )
      }
      assertEquals(Boolean(app), Boolean(t.deployable), `${t.slug}: app node`)
      if (app) {
        assertEquals("url" in app, Boolean(t.live), `${t.slug}: app url`)
        assert(
          !String(app.url ?? "").includes("github.com"),
          `${t.slug}: app url is a repository`,
        )
      }
      const text = JSON.stringify(
        nodes.filter((n) =>
          n["@type"] === "SoftwareSourceCode" ||
          n["@type"] === "SoftwareApplication"
        ),
      )
      for (const banned of ["Review", "AggregateRating", "Offer"]) {
        assert(!text.includes(banned), `${t.slug}: ${banned} in JSON-LD`)
      }
    }
  },
)

siteTest(
  "every page saying CI status says whether it is the committed snapshot",
  async (site) => {
    for (const path of ["/tools", "/tools/mig", "/tools/ts-libs"]) {
      const text = visibleText(await site.html(path))
      assert(text.includes("committed snapshot"), `${path}: no freshness note`)
    }
  },
)

siteTest(
  "posts link their tool, and product pages link back",
  async (site) => {
    const withPosts = tools.filter((t) => t.posts?.length)
    assertEquals(withPosts.length, 10)
    for (const t of withPosts) {
      const page = await site.html(`/tools/${t.slug}`)
      for (const slug of t.posts!) {
        assertEquals(
          page.includes(`href="/blog/${slug}"`),
          t.kind !== "workflow",
          `${t.slug} -> ${slug}`,
        )
        const post = await site.html(`/blog/${slug}`)
        assert(
          post.includes(`href="/tools/${t.slug}"`),
          `/blog/${slug} does not link /tools/${t.slug}`,
        )
        assert(
          post.includes(
            `href="/tools/${t.slug}" data-umami-event="cta" data-umami-event-place="top" data-umami-event-target="/tools/${t.slug}"`,
          ),
          `/blog/${slug} link to /tools/${t.slug} carries no Umami event`,
        )
      }
    }
  },
)

siteTest(
  "every product page ends with the Two ways to use it band, then three more tools, and its links carry Umami events",
  async (site) => {
    for (const t of tools) {
      if (t.kind === "workflow") continue
      const html = await site.html(`/tools/${t.slug}`)
      assertEquals(count(html, /data-tool-doors/g), 1, t.slug)
      assertEquals(count(html, /data-closing-band/g), 1, t.slug)
      const page = pageBody(html)
      const band = page.slice(
        page.indexOf("data-closing-band"),
        page.indexOf("data-tool-more"),
      )
      assert(
        page.indexOf("data-closing-band") < page.indexOf("data-tool-more"),
        `${t.slug}: More tools follows the band`,
      )
      const text = visibleText(`<x ${band}`)
      assert(text.startsWith("Two ways to use it"), `${t.slug}: ${text}`)
      assertEquals(count(band, /data-tool-door="yourself"/g), 1, t.slug)
      assertEquals(count(band, /data-tool-door="build"/g), 1, t.slug)
      const offer = t.catalogSlug ? `/catalog/${t.catalogSlug}` : "/catalog"
      assert(
        band.includes(
          `data-umami-event="cta" data-umami-event-place="band" data-umami-event-target="${offer}"`,
        ),
        `${t.slug}: offer event`,
      )
      assert(
        text.includes(t.catalogSlug ? "See the MVP offer" : "Services"),
        `${t.slug}: offer link`,
      )
      // A page's own `buildLine` is checked by that page's test.
      if (!t.catalogSlug && t.slug !== "issuemill") {
        assert(
          text.includes(
            "Need something like this for your team? That's my day job.",
          ),
          `${t.slug}: build line`,
        )
      }
      if (t.repo) {
        assert(
          band.includes(
            `href="https://github.com/${t.repo}" data-umami-event="outbound" data-umami-event-to="github" data-umami-event-item="${t.slug}" data-umami-event-place="band"`,
          ),
          `${t.slug}: GitHub event`,
        )
      }
      if (t.registry?.published || t.quickStart) {
        assert(
          band.includes(
            `data-umami-event="tool-install-copy" data-umami-event-item="${t.slug}"`,
          ),
          `${t.slug}: install copy event in the band`,
        )
      }
      const more = page.slice(page.indexOf("data-tool-more"))
      assertEquals(count(more, /<h3/g), 3, `${t.slug}: more tools`)
    }
  },
)

siteTest(
  "every More tools card's job line is a sentence starting with a capital",
  async (site) => {
    for (const t of tools) {
      if (t.kind === "workflow") continue
      const html = await site.html(`/tools/${t.slug}`)
      const page = pageBody(html)
      const more = page.slice(page.indexOf("data-tool-more"))
      const jobs = [...more.matchAll(/<p data-tool-job[^>]*>([\s\S]*?)<\/p>/g)]
        .map((m) => visibleText(m[1]))
      assertEquals(jobs.length, 3, `${t.slug}: job lines`)
      for (const job of jobs) {
        assert(/^\p{Lu}.*\.$/u.test(job), `${t.slug}: "${job}"`)
      }
    }
  },
)

siteTest(
  "the hub and the tool pages are cached for an hour",
  async (site) => {
    for (const path of ["/tools", "/tools/mig"]) {
      const res = await site.get(path)
      await res.body?.cancel()
      assertEquals(
        res.headers.get("cache-control"),
        "public, max-age=3600, stale-while-revalidate=600",
        path,
      )
    }
  },
)

siteTest(
  "preact-components credits Eirene visibly, with both links",
  async (site) => {
    const html = await site.html("/tools/preact-components")
    const credit = html.match(/<p[^>]*data-credit[^>]*>([\s\S]*?)<\/p>/)?.[1] ??
      ""
    assert(visibleText(credit).includes("Eirene"), "no visible Eirene credit")
    assert(credit.includes('href="https://github.com/Eirene"'))
    assert(credit.includes('href="https://isorokina.com/"'))
  },
)

siteTest(
  "each link between repos is labelled Planned or Today, as lib/tools.ts says",
  async (site) => {
    for (const t of tools) {
      const html = await site.html(`/tools/${t.slug}`)
      const labels = [
        ...html.matchAll(
          /<li[^>]*data-relation="[^"]*"[^>]*>([\s\S]*?)<\/li>/g,
        ),
      ]
        .map((m) => visibleText(m[1]).split(" ")[0])
      assertEquals(
        labels,
        !hasDefaultMiddle(t.slug)
          ? []
          : (t.fits ?? []).map((f) => (f.planned ? "Planned" : "Today")),
        t.slug,
      )
    }
  },
)

siteTest(
  "the /tools row and both llms files credit Eirene for preact-components",
  async (site) => {
    const hub = await site.html("/tools")
    const rowStart = hub.indexOf('data-tool="preact-components"')
    const row = hub.slice(rowStart, hub.indexOf("</li>", rowStart))
    const credit = row.match(/<p[^>]*data-credit[^>]*>([\s\S]*?)<\/p>/)?.[1] ??
      ""
    assert(
      visibleText(credit).includes("Eirene"),
      "no visible Eirene credit on the /tools row",
    )
    assert(credit.includes('href="https://github.com/Eirene"'))
    assert(credit.includes('href="https://isorokina.com/"'))
    for (const path of ["/llms.txt", "/llms-full.txt"]) {
      const line = (await site.html(path)).split("\n")
        .find((l) => l.startsWith("- [preact-components](")) ?? ""
      assert(
        line.includes("Eirene"),
        `${path}: the preact-components line does not name Eirene`,
      )
    }
  },
)

siteTest("an unknown tool slug answers 404", async (site) => {
  const res = await site.get("/tools/no-such-tool")
  await res.body?.cancel()
  assertEquals(res.status, 404)
})

siteTest(
  "the sitemap and llms files list every tool, and never an unpublished install",
  async (site) => {
    const sitemap = await site.html("/sitemap.xml")
    assert(sitemap.includes("<loc>https://antonshubin.com/tools</loc>"))
    for (const path of ["/llms.txt", "/llms-full.txt"]) {
      const text = await site.html(path)
      for (const t of tools) {
        assert(text.includes(`/tools/${t.slug})`), `${path} misses ${t.slug}`)
      }
    }
    for (const t of tools) {
      assert(
        sitemap.includes(`/tools/${t.slug}</loc>`),
        `sitemap misses ${t.slug}`,
      )
    }
    // The unpublished tool must not offer its command in the llms files either.
    const unpublished = tools.filter((t) => t.registry?.published === false)
    const llms = await site.html("/llms.txt")
    for (const t of unpublished) {
      assert(
        !llms.includes(t.registry!.install),
        `${t.slug}: llms.txt offers its install`,
      )
    }
  },
)

siteTest(
  "a tool with no registry, CI or repository shows no install line, version, CI pill or repository row",
  async (site) => {
    const bare = tools.filter((t) => !t.registry && !t.ci && !t.repo)
    assert(bare.length > 0, "no tool without registry, CI and repo to check")
    for (const t of bare) {
      const page = await site.html(`/tools/${t.slug}`)
      assertEquals(count(page, /data-install=/g), 0, `${t.slug}: install`)
      assertEquals(count(page, /data-version/g), 0, `${t.slug}: version`)
      assertEquals(count(page, /data-ci-status=/g), 0, `${t.slug}: CI`)
      assertEquals(
        count(page, />Repository</g),
        0,
        `${t.slug}: repository row`,
      )
      assert(
        !page.includes("Star it or open an issue"),
        `${t.slug}: a star-it door with no repository`,
      )
      const hub = await site.html("/tools")
      const rowStart = hub.indexOf(`data-tool="${t.slug}"`)
      const row = hub.slice(rowStart, hub.indexOf("</li>", rowStart))
      assertEquals(count(row, /data-install=|data-ci-status=/g), 0, t.slug)
    }
  },
)

siteTest(
  "a running tool shows In use, and no tool page calls a repository link Live",
  async (site) => {
    const mig = visibleText(await site.html("/tools/mig"))
    assert(mig.includes("In use"), "/tools/mig has no In use status")
    for (const t of tools) {
      const html = await site.html(`/tools/${t.slug}`)
      const liveRow = html.match(
        /<dt[^>]*>Live<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/,
      )?.[1]
      if (liveRow) {
        assert(
          !liveRow.includes('href="https://github.com/'),
          `${t.slug}: Live links a repository`,
        )
      } else {
        assert(!t.live, `${t.slug}: live link has no Live row`)
      }
    }
  },
)

siteTest(
  "zond's page no longer names probe-home, and mig's page links the booking page",
  async (site) => {
    const zond = await site.html("/tools/zond")
    assert(!zond.includes("probe-home"), "zond still names probe-home")
    const mig = await site.html("/tools/mig")
    assert(mig.includes('href="/book"'), "mig does not link /book")
  },
)

siteTest(
  "an old /work URL of a moved own project answers one 301 to its tool page, and the tool page answers 200",
  async (site) => {
    for (
      const [from, to] of [
        ["/work/mig", "/tools/mig"],
        ["/projects/rostok", "/tools/rostok"],
        ["/work/todoapp-caldav/", "/tools/caldav-tasks-web"],
        ["/projects/todoapp-caldav", "/tools/caldav-tasks-web"],
      ]
    ) {
      const res = await site.get(from)
      await res.body?.cancel()
      assertEquals(res.status, 301, from)
      assertEquals(
        new URL(res.headers.get("location")!, "http://x").pathname,
        to,
      )
      const target = await site.get(to)
      await target.body?.cancel()
      assertEquals(target.status, 200, to)
    }
  },
)

/** The `<meta name="description">` content of a page. */
function metaDescriptionOf(html: string): string {
  const tag = html.match(/<meta[^>]*name="description"[^>]*>/)?.[0] ?? ""
  return tag.match(/content="([^"]*)"/)?.[1] ?? ""
}

siteTest(
  "every tool page's meta description is one line of at most 160 characters",
  async (site) => {
    for (const t of tools) {
      const raw = metaDescriptionOf(await site.html(`/tools/${t.slug}`))
      assert(!/[\n\r]/.test(raw), `${t.slug}: a newline`)
      const description = visibleText(raw)
      assert(description.length > 0, `${t.slug}: empty description`)
      assert(
        description.length <= 160,
        `${t.slug}: ${description.length} characters`,
      )
    }
  },
)

siteTest(
  "the hub's meta description promises no install command or live proof",
  async (site) => {
    const description = metaDescriptionOf(await site.html("/tools"))
    assert(description.length > 0 && description.length <= 160, description)
    for (const word of ["install", "proof"]) {
      assert(
        !description.toLowerCase().includes(word),
        `hub description says "${word}"`,
      )
    }
  },
)

siteTest(
  "a tool page shows the licence the registry or GitHub names",
  async (site) => {
    for (const t of tools) {
      const licence = toolLicence(t)
      const page = visibleText(await site.html(`/tools/${t.slug}`))
      if (licence) {
        assert(page.includes(licence), `${t.slug}: page has no ${licence}`)
      }
    }
    assertEquals(toolLicence(tool("mig")), "AGPL-3.0")
  },
)

siteTest(
  "a tool URL with a trailing slash answers one 301 to the slash-free page",
  async (site) => {
    const res = await site.get("/tools/mig/")
    await res.body?.cancel()
    assertEquals(res.status, 301)
    assertEquals(
      new URL(res.headers.get("location")!, "http://x").pathname,
      "/tools/mig",
    )
  },
)

Deno.test("a tool page's closing band carries a Book action", async () => {
  const site = await startSite({
    env: { SCHEDULE_URL: "https://meet.example.com/book" },
  })
  try {
    for (const t of tools) {
      if (t.kind === "workflow") continue
      const html = await site.html(`/tools/${t.slug}`)
      const page = pageBody(html)
      const band = page.slice(page.indexOf("data-closing-band"))
      assertEquals(count(band, /data-primary-book/g), 1, t.slug)
      assert(
        band.includes(
          `data-umami-event="book" data-umami-event-place="band" data-umami-event-item="${t.slug}"`,
        ),
        `${t.slug}: Book event`,
      )
    }
  } finally {
    await site.stop()
  }
})

siteTest(
  "an archived tool's page offers no way to open an issue",
  async (site) => {
    const archived = tools.filter((t) => t.status === "archived" && t.repo)
    assert(archived.length > 0, "no archived tool with a repository")
    for (const t of archived) {
      const html = await site.html(`/tools/${t.slug}`)
      assert(!html.includes("Report an issue"), `${t.slug}: Report an issue`)
      assert(!html.includes("open an issue"), `${t.slug}: open an issue`)
      assert(!html.includes(`${t.repo}/issues`), `${t.slug}: issues link`)
      assert(
        html.includes(`https://github.com/${t.repo}"`),
        `${t.slug}: repo link`,
      )
    }
  },
)

siteTest(
  "no tool page says Report an issue, Star on GitHub or Don't use it if, and every link to its repository or its issues reads View on GitHub or open issues",
  async (site) => {
    for (const t of tools) {
      const page = pageBody(await site.html(`/tools/${t.slug}`))
      const text = visibleText(page)
      for (
        const gone of ["Report an issue", "Star on GitHub", "Don't use it if"]
      ) {
        assert(!text.includes(gone), `${t.slug}: "${gone}"`)
      }
      const repo = `https://github.com/${t.repo}`
      const links = [
        ...page.matchAll(/<a [^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g),
      ]
        .filter(([, href]) => href === repo || href === `${repo}/issues`)
        .map(([, , label]) => visibleText(label))
      for (const label of links) {
        assert(
          label === "View on GitHub" || label === "open issues",
          `${t.slug}: GitHub link "${label}"`,
        )
      }
    }
  },
)

siteTest(
  "the workflow page does not link or advertise a repository",
  async (site) => {
    const html = await site.html("/tools/dotfiles")
    assert(!html.includes("github.com/spy4x/dotfiles"), "workflow repository")
  },
)

/** The tools whose entry has a `headline`: the showcase pages (#448). */
const showcaseTools = tools.filter((t) => t.headline)

siteTest(
  "a showcase tool page shows its hero shot, a feature card with its shot for each feature, the quick start and where it stands",
  async (site) => {
    assert(
      showcaseTools.length > 0,
      "no tool has a headline: nothing to check",
    )
    for (const t of showcaseTools) {
      const html = await site.html(`/tools/${t.slug}`)
      const page = pageBody(html)
      assertEquals(count(page, /data-tool-hero(?![\w-])/g), 1, t.slug)
      if (t.hero) {
        // The hero is the page's one eager, high-priority image.
        const eager = [...page.matchAll(/<img[^>]*fetchpriority="high"[^>]*>/g)]
          .map(([tag]) => tag)
        assertEquals(eager.length, 1, `${t.slug}: eager images`)
        // Fresh appends a cache-busting query to a static path.
        assert(eager[0].includes(`src="${t.hero.src}`), eager[0])
        assertEquals(
          visibleText(eager[0].match(/alt="([^"]*)"/)?.[1] ?? ""),
          t.hero.alt,
        )
      }
      const cards = page.split('data-e2e="feature-card"').slice(1)
      assertEquals(cards.length, t.features?.length ?? 0, `${t.slug}: cards`)
      for (const [i, card] of cards.entries()) {
        const f = t.features![i]
        assert(visibleText(`<x ${card}`).includes(f.title), f.title)
        assert(visibleText(`<x ${card}`).includes(f.text), f.title)
        for (const shot of [f.shot, f.phoneShot]) {
          if (!shot) continue
          assert(card.includes(`src="${shot.src}`), `${f.title}: ${shot.src}`)
        }
        if (f.shot) {
          assert(card.includes('loading="lazy"'), `${f.title}: lazy`)
        }
      }
      if (t.quickStart) {
        const quick = page.slice(page.indexOf("data-quick-start"))
        assert(
          visibleText(`<x ${quick}`).includes(t.quickStart.command),
          `${t.slug}: quick start command`,
        )
        assert(
          quick.includes(
            `data-umami-event="tool-install-copy" data-umami-event-item="${t.slug}"`,
          ),
          `${t.slug}: copy event`,
        )
      }
      const works = page.slice(page.indexOf("data-works"))
      for (const w of t.works ?? []) {
        assert(visibleText(`<x ${works}`).includes(w), `${t.slug}: ${w}`)
      }
      if (t.works?.length && t.repo) {
        const notYet = page.slice(page.indexOf("data-not-yet"))
        assert(
          notYet.includes(`href="https://github.com/${t.repo}/issues"`),
          `${t.slug}: open issues link`,
        )
      }
      if (!t.posts?.length) continue
      // On a phone the facts card comes after the middle and before the
      // fit lists and the story (#454).
      assert(page.includes("data-story"), `${t.slug}: no story`)
      assert(
        page.indexOf("data-fact-card") < page.indexOf("data-story"),
        `${t.slug}: fact card order`,
      )
    }
  },
)

siteTest(
  "a tool page draws a feature card, quick start or works card only from its own data, and What it is only with summary left after the lede",
  async (site) => {
    for (const t of tools) {
      const page = pageBody(await site.html(`/tools/${t.slug}`))
      const markers: [string, boolean][] = [
        ['data-e2e="feature-card"', Boolean(t.features?.length)],
        ["data-quick-start", Boolean(t.quickStart)],
        ["data-works", Boolean(t.works?.length)],
        [
          'id="what"',
          hasDefaultMiddle(t.slug) && !t.features &&
          (Boolean(!t.lede && summaryAfterLede(t)) || Boolean(t.packages)),
        ],
      ]
      for (const [marker, expected] of markers) {
        assertEquals(page.includes(marker), expected, `${t.slug}: ${marker}`)
      }
    }
  },
)

siteTest(
  "a tool page takes its title and meta description from pageTitle and lede, and its JSON-LD names the hero still, website and posts",
  async (site) => {
    for (const t of tools) {
      const html = await site.html(`/tools/${t.slug}`)
      const title = html.match(/<title>([^<]*)<\/title>/)?.[1] ?? ""
      assertEquals(
        visibleText(title),
        `${t.pageTitle ?? `${t.name}: ${t.job}`} — Anton Shubin`,
        t.slug,
      )
      if (t.lede) {
        const description = visibleText(metaDescriptionOf(html))
        assert(
          t.lede.startsWith(description.replace(/…$/, "")),
          `${t.slug}: description is not the lede: ${description}`,
        )
      }
      const code = (jsonLd(html) as Record<string, unknown>[]).find((n) =>
        n["@type"] === "SoftwareSourceCode"
      )
      if (!code) continue
      const still = t.clip?.poster ?? t.hero ?? t.screenshots?.[0]
      assertEquals(
        code.image,
        still ? `https://antonshubin.com${still.src}` : undefined,
        `${t.slug}: image`,
      )
      assertEquals(
        code.sameAs,
        t.website ? [`https://github.com/${t.repo}`, t.website] : undefined,
        `${t.slug}: sameAs`,
      )
      assertEquals(
        code.subjectOf,
        t.headline && t.posts?.length
          ? t.posts.map((p) => ({
            "@id": `https://antonshubin.com/blog/${p}#article`,
          }))
          : undefined,
        `${t.slug}: subjectOf`,
      )
    }
  },
)

siteTest(
  "a starter's catalog item links back to its tool page",
  async (site) => {
    const starters = tools.filter((t) => t.kind === "starter" && t.catalogSlug)
    assert(starters.length > 0, "no starter names a catalog item")
    for (const t of starters) {
      const page = pageBody(await site.html(`/catalog/${t.catalogSlug}`))
      const line = page.slice(page.indexOf("data-built-on"))
      assert(page.includes("data-built-on"), `${t.catalogSlug}: no line`)
      assert(
        line.slice(0, line.indexOf("</p>")).includes(`href="/tools/${t.slug}"`),
        `${t.catalogSlug} does not link /tools/${t.slug}`,
      )
    }
  },
)

siteTest(
  "every tool page heads its second fit list Skip it if",
  async (site) => {
    for (const t of tools.filter((t) => t.dontUseIf?.length)) {
      const headings = [
        ...pageBody(await site.html(`/tools/${t.slug}`)).matchAll(
          /<h2[^>]*>([\s\S]*?)<\/h2>/g,
        ),
      ].map(([, h]) => visibleText(h))
      assert(headings.includes("Skip it if"), `${t.slug}: no "Skip it if"`)
    }
  },
)

// #452: a screen reader tells copy buttons apart by name only, so each says
// what it copies. Two buttons share a name only when they copy the same text
// (a quick start shown under the hero and again in the band).
const COPY_NAMES: Record<string, string[]> = {
  "caldav-mcp": ["Copy claude_desktop_config.json"],
  mig: [
    "Copy compose.yml",
    "Copy the embed code",
    "Copy the install command for mig",
  ],
  oko: [
    "Copy config.json (one service)",
    "Copy compose.yml",
    "Copy oko/config.json",
  ],
  seed: [
    "Copy the quick-start command",
    "Copy the set-up commands",
    "Copy the start command",
    "Copy the quick-start command",
  ],
  "ts-libs": [
    "Copy the commands",
    ...tsLibsPackages.map((p) =>
      `Copy the install command for @spy4x/${p.name}`
    ),
    "Copy the commands",
  ],
  zond: [
    "Copy compose.yml",
    "Copy zond.yml",
    "Copy the start command",
    "Copy the Gatus endpoint",
  ],
}

siteTest(
  "each copy button on a tool page is named by what it copies",
  async (site) => {
    for (const [slug, names] of Object.entries(COPY_NAMES)) {
      const page = pageBody(await site.html(`/tools/${slug}`))
      assertEquals(copyButtonNames(page), names, slug)
    }
  },
)

// #757: a code sample wrote oko's icon as a JSON escape, and the page showed
// the escape text instead of the emoji.
siteTest(
  "no tool page shows a JSON escape of an emoji as text",
  async (site) => {
    for (const t of tools) {
      const text = visibleText(await site.html(`/tools/${t.slug}`))
      const escape = text.match(/\\u[dD][89abAB][0-9a-fA-F]{2}/)
      assert(!escape, `${t.slug} shows "${escape?.[0]}"`)
    }
  },
)

siteTest(
  "the hub names each install line's copy button after its tool",
  async (site) => {
    const names = copyButtonNames(pageBody(await site.html("/tools")))
    assert(names.length > 1, `${names.length} copy buttons on the hub`)
    assertEquals(new Set(names).size, names.length, names.join("\n"))
    for (const name of names) {
      assert(name.startsWith("Copy the install command for "), name)
    }
  },
)
