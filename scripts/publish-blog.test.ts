import {
  assertEquals,
  assertStringIncludes,
  assertThrows,
} from "jsr:@std/assert@^1.0.0"
import type { BlogArticle } from "@/lib/data.ts"
import {
  LIVE_CHECK_TIMEOUT_MS,
  OLD_POST_DAYS,
  parsePublishArgs,
  type Post,
  publishBlog,
  type PublishDeps,
  readPost,
  sshArgs,
} from "./publish-blog.ts"
import { publishOnDevTo } from "./devto.ts"
import {
  ALREADY_SENT_EXIT_CODE,
  parsePostAnnouncement,
} from "./send-newsletter.ts"
import { CHANNELS } from "./utm.ts"
import { INDEXNOW_ENDPOINT } from "@/lib/indexnow.ts"

const ARTICLE: BlogArticle = {
  title: "A <test> post",
  slug: "a-test-post",
  description: "What the post is about",
  tldr: ["One point.", "Another point."],
  readTime: 3,
  publishedAt: "2026-09-26",
  topic: "ai-mcp",
  coverImage: "/img/blog/a-test-post/cover.png",
  coverAlt: "A cover",
  coverSize: { width: 1000, height: 420 },
}

const POST: Post = {
  article: ARTICLE,
  body: "Body text.",
  campaign: "a-campaign",
}

interface Recorder {
  deps: PublishDeps
  fetched: string[]
  inits: (RequestInit | undefined)[]
  devTo: {
    title: string
    slug: string
    body: string
    campaign: string
    coverImage?: string
  }[]
  remote: { command: string; stdin: string }[]
  writes: Record<string, string>
  out: string[]
  err: string[]
}

function fakes(
  {
    status = 200,
    remoteCode = 0,
    devToOk = true,
    readPost: read = () => Promise.resolve(POST),
    now = NEW,
  }: {
    status?: number | "network-error"
    /** The remote send's exit code, or "throws" when ssh cannot run. */
    remoteCode?: number | "throws"
    /** What the Dev.to publish resolves to, or "throws". */
    devToOk?: boolean | "throws"
    readPost?: (slug: string) => Promise<Post>
    /** The clock the run reads; by default the day ARTICLE was published. */
    now?: Date
  } = {},
): Recorder {
  const r: Recorder = {
    fetched: [],
    inits: [],
    devTo: [],
    remote: [],
    writes: {},
    out: [],
    err: [],
    deps: {} as PublishDeps,
  }
  r.deps = {
    fetch: ((url: string, init?: RequestInit) => {
      r.fetched.push(url)
      r.inits.push(init)
      if (status === "network-error") {
        return Promise.reject(new Error("dns failed"))
      }
      return Promise.resolve(new Response("page", { status }))
    }) as typeof fetch,
    publishDevTo: (title, slug, body, campaign, coverImage) => {
      r.devTo.push({ title, slug, body, campaign, coverImage })
      if (devToOk === "throws") return Promise.reject(new Error("boom"))
      return Promise.resolve(devToOk)
    },
    runRemote: (command, stdin) => {
      r.remote.push({ command, stdin })
      if (remoteCode === "throws") {
        return Promise.reject(new Error("ssh not found"))
      }
      return Promise.resolve(remoteCode)
    },
    readPost: read,
    writeFile: (path, content) => {
      r.writes[path] = content
      return Promise.resolve()
    },
    log: (line) => r.out.push(line),
    error: (line) => r.err.push(line),
    now: () => now,
  }
  return r
}

/** Late on the day ARTICLE was published, in UTC. */
const NEW = new Date("2026-09-26T23:00:00.000Z")

/** `days` calendar days after ARTICLE's publishedAt, late in the day (UTC). */
function daysLater(days: number): Date {
  return new Date(NEW.getTime() + days * 86_400_000)
}

const DEFAULT_RUN = { slug: "a-test-post" }
const TEST_RUN = { slug: "a-test-post", testNewsletter: true }
const SEND_COMMAND =
  "docker exec -i antonshubincom-web deno run -A scripts/send-newsletter.ts --stdin-json"

Deno.test("the send's ssh ends a dead connection, with its options before the server", () => {
  assertEquals(sshArgs("docker exec -i web send"), [
    "-o",
    "ConnectTimeout=10",
    "-o",
    "ServerAliveInterval=15",
    "-o",
    "ServerAliveCountMax=4",
    "cloudlab",
    "docker exec -i web send",
  ])
})

Deno.test("a post that answers anything but 200 exits 1 with no Dev.to publish and no send", async () => {
  for (const status of [301, 404, 503]) {
    for (const args of [DEFAULT_RUN, TEST_RUN]) {
      const r = fakes({ status })
      assertEquals(await publishBlog(args, r.deps), 1)
      assertEquals(r.fetched, ["https://antonshubin.com/blog/a-test-post"])
      assertEquals(r.devTo.length, 0)
      assertEquals(r.remote.length, 0)
      assertStringIncludes(r.err.join("\n"), `answered ${status}`)
    }
  }
})

Deno.test("the live check does not follow redirects and gives fetch an abort signal", async () => {
  const r = fakes()
  await publishBlog(DEFAULT_RUN, r.deps)
  assertEquals(r.inits[0]?.redirect, "manual")
  assertEquals(r.inits[0]?.signal instanceof AbortSignal, true)
})

Deno.test("a live check that fails to connect counts as not live", async () => {
  const r = fakes({ status: "network-error" })
  assertEquals(await publishBlog(DEFAULT_RUN, r.deps), 1)
  assertEquals(r.devTo.length, 0)
  assertEquals(r.remote.length, 0)
})

Deno.test("a missing post or data entry exits 1 before any request", async () => {
  const r = fakes({
    readPost: () => Promise.reject(new Error("No post at x")),
  })
  assertEquals(await publishBlog(DEFAULT_RUN, r.deps), 1)
  assertEquals(r.fetched.length, 0)
  assertEquals(r.remote.length, 0)
  assertEquals(r.err, ["No post at x"])
})

Deno.test("one default run publishes the post on Dev.to and sends the newsletter once", async () => {
  const r = fakes()
  assertEquals(await publishBlog(DEFAULT_RUN, r.deps), 0)
  assertEquals(r.remote.map((c) => c.command), [SEND_COMMAND])
  assertEquals(r.err, [])
  assertEquals(r.devTo, [{
    title: "A <test> post",
    slug: "a-test-post",
    body:
      "What the post is about\n\n**TL;DR**\n\n- One point.\n- Another point.\n\nBody text.",
    campaign: "a-campaign",
    coverImage: "/img/blog/a-test-post/cover.png",
  }])
})

Deno.test("a Dev.to failure still sends the newsletter, exits 1 and names Dev.to", async () => {
  for (const devToOk of [false, "throws"] as const) {
    const r = fakes({ devToOk })
    assertEquals(await publishBlog(DEFAULT_RUN, r.deps), 1, String(devToOk))
    assertEquals(r.remote.map((c) => c.command), [SEND_COMMAND])
    assertStringIncludes(r.err.join("\n"), "not published on Dev.to")
  }
})

Deno.test("a failed newsletter send still publishes on Dev.to and exits with the send's code", async () => {
  const r = fakes({ remoteCode: 2 })
  assertEquals(await publishBlog(DEFAULT_RUN, r.deps), 2)
  assertEquals(r.devTo.length, 1)
  assertStringIncludes(r.err.join("\n"), "newsletter send exited with 2")
  assertEquals(r.err.join("\n").includes("Dev.to"), false)
})

Deno.test("a send the container refuses as already sent counts as success: exit 0, an already-sent line, no Failed line", async () => {
  const r = fakes({ remoteCode: ALREADY_SENT_EXIT_CODE })
  assertEquals(await publishBlog(DEFAULT_RUN, r.deps), 0)
  assertEquals(r.devTo.length, 1)
  assertEquals(r.remote.map((c) => c.command), [SEND_COMMAND])
  assertStringIncludes(r.out.join("\n"), "already sent")
  assertStringIncludes(r.out.join("\n"), "nothing was sent")
  assertEquals(r.err, [])
})

Deno.test("an already-sent send with a Dev.to failure exits 1 and names only Dev.to", async () => {
  const r = fakes({ remoteCode: ALREADY_SENT_EXIT_CODE, devToOk: false })
  assertEquals(await publishBlog(DEFAULT_RUN, r.deps), 1)
  assertEquals(r.err, ["Failed: the post is not published on Dev.to."])
})

Deno.test("a post published more than 7 days ago publishes on Dev.to, sends no newsletter, exits 0 and names --send-old-post", async () => {
  assertEquals(OLD_POST_DAYS, 7)
  const r = fakes({ now: daysLater(8) })
  assertEquals(await publishBlog(DEFAULT_RUN, r.deps), 0)
  assertEquals(r.devTo.length, 1)
  assertEquals(r.remote.length, 0)
  assertStringIncludes(r.out.join("\n"), "IndexNow")
  assertStringIncludes(r.out.join("\n"), "utm_campaign=a-campaign")
  assertStringIncludes(r.out.join("\n"), "--send-old-post")
  assertEquals(r.err, [])
})

Deno.test("an old post with --send-old-post sends the newsletter", async () => {
  const r = fakes({ now: daysLater(8) })
  assertEquals(
    await publishBlog({ ...DEFAULT_RUN, sendOldPost: true }, r.deps),
    0,
  )
  assertEquals(r.remote.map((c) => c.command), [SEND_COMMAND])
})

Deno.test("a post published exactly 7 days ago, today or in the future still sends the newsletter", async () => {
  for (const days of [7, 0, -3]) {
    const r = fakes({ now: daysLater(days) })
    assertEquals(await publishBlog(DEFAULT_RUN, r.deps), 0, String(days))
    assertEquals(r.remote.map((c) => c.command), [SEND_COMMAND], String(days))
  }
})

Deno.test("an old post whose Dev.to publish fails exits 1 without a send", async () => {
  const r = fakes({ now: daysLater(8), devToOk: false })
  assertEquals(await publishBlog(DEFAULT_RUN, r.deps), 1)
  assertEquals(r.remote.length, 0)
  assertEquals(r.err, ["Failed: the post is not published on Dev.to."])
})

Deno.test("a send that cannot start over ssh exits 1 after publishing on Dev.to", async () => {
  const r = fakes({ remoteCode: "throws" })
  assertEquals(await publishBlog(DEFAULT_RUN, r.deps), 1)
  assertEquals(r.devTo.length, 1)
  assertStringIncludes(r.err.join("\n"), "ssh not found")
})

Deno.test("a second run updates the one Dev.to article, hands the container the same slug to refuse and exits 0", async () => {
  // A Dev.to that remembers what it was given, behind the real publishOnDevTo.
  const articles: { id: number; canonical_url: string }[] = []
  const calls: string[] = []
  const originalFetch = globalThis.fetch
  globalThis.fetch = ((url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET"
    calls.push(`${method} ${url.replace("https://dev.to/api", "")}`)
    if (method === "GET") return Promise.resolve(Response.json(articles))
    if (method === "POST") {
      const { article } = JSON.parse(String(init?.body))
      articles.push({
        id: articles.length + 1,
        canonical_url: article.canonical_url,
      })
    }
    return Promise.resolve(new Response("{}", { status: 200 }))
  }) as typeof fetch
  const sent = new Set<string>()
  const r = fakes()
  r.deps.publishDevTo = (title, slug, body, campaign, cover) =>
    publishOnDevTo(title, slug, body, campaign, cover, "test-key")
  // The container's send-newsletter.ts refuses a slug it already sent (its own tests).
  r.deps.runRemote = (_command, stdin) => {
    const { slug } = parsePostAnnouncement(stdin)
    if (sent.has(slug)) return Promise.resolve(ALREADY_SENT_EXIT_CODE)
    sent.add(slug)
    return Promise.resolve(0)
  }
  try {
    assertEquals(await publishBlog(DEFAULT_RUN, r.deps), 0)
    // The container refuses the rerun's send; nothing new went out, and that
    // is no failure.
    assertEquals(await publishBlog(DEFAULT_RUN, r.deps), 0)
  } finally {
    globalThis.fetch = originalFetch
  }
  assertEquals(articles.length, 1)
  assertEquals(calls, [
    "GET /articles/me/all?per_page=1000",
    "POST /articles",
    "GET /articles/me/all?per_page=1000",
    "PUT /articles/1",
  ])
  assertEquals([...sent], ["a-test-post"])
})

Deno.test("a Dev.to that never answers still lets the newsletter go out once, then exits 1 naming Dev.to", async () => {
  const originalFetch = globalThis.fetch
  const originalTimeout = AbortSignal.timeout
  const limits: number[] = []
  const controllers: AbortController[] = []
  const reached = Promise.withResolvers<void>()
  AbortSignal.timeout = (ms: number) => {
    limits.push(ms)
    const controller = new AbortController()
    controllers.push(controller)
    return controller.signal
  }
  globalThis.fetch = ((_: string, init?: RequestInit) => {
    reached.resolve()
    return new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener(
        "abort",
        () => reject(new Error("aborted")),
      )
    })
  }) as typeof fetch
  const r = fakes()
  r.deps.publishDevTo = (title, slug, body, campaign, cover) =>
    publishOnDevTo(title, slug, body, campaign, cover, "test-key")
  try {
    const done = publishBlog(DEFAULT_RUN, r.deps)
    await reached.promise
    // Asserted before awaiting: without a limit `done` would never settle.
    // The first limit is the live check's, the second the Dev.to lookup's.
    assertEquals(limits, [LIVE_CHECK_TIMEOUT_MS, 30_000])
    controllers[1].abort()
    assertEquals(await done, 1)
  } finally {
    globalThis.fetch = originalFetch
    AbortSignal.timeout = originalTimeout
  }
  assertEquals(r.remote.map((c) => c.command), [SEND_COMMAND])
  assertEquals(r.err, ["Failed: the post is not published on Dev.to."])
})

Deno.test("the default run prints every channel's tagged link with the post's campaign", async () => {
  const r = fakes()
  await publishBlog(DEFAULT_RUN, r.deps)
  const out = r.out.join("\n")
  for (const { source, medium } of CHANNELS) {
    assertStringIncludes(
      out,
      `https://antonshubin.com/blog/a-test-post?utm_source=${source}&utm_medium=${medium}&utm_campaign=a-campaign`,
    )
  }
})

Deno.test("the default run pings IndexNow with the post and /blog; a test send does not", async () => {
  const r = fakes()
  await publishBlog(DEFAULT_RUN, r.deps)
  const i = r.fetched.indexOf(INDEXNOW_ENDPOINT)
  assertEquals(JSON.parse(String(r.inits[i]?.body)).urlList, [
    "https://antonshubin.com/blog/a-test-post",
    "https://antonshubin.com/blog",
  ])
  assertStringIncludes(r.out.join("\n"), "IndexNow: submitted 2 URL(s)")
  const send = fakes()
  await publishBlog(TEST_RUN, send.deps)
  assertEquals(send.fetched.includes(INDEXNOW_ENDPOINT), false)
})

/** The announcement the default run pipes to the container, for `article`. */
async function announcementFor(article: BlogArticle) {
  const r = fakes({ readPost: () => Promise.resolve({ ...POST, article }) })
  await publishBlog(DEFAULT_RUN, r.deps)
  return parsePostAnnouncement(r.remote[0].stdin)
}

Deno.test("the newsletter is a letter: portrait, cover, intro, In short with the TL;DR escaped, one button, the reply line, unsubscribe, and no booking P.S.", async () => {
  const mail = await announcementFor({
    ...ARTICLE,
    intro: "Why I wrote <this>.",
    coverAlt: "A dashboard",
    coverSize: { width: 1000, height: 420 },
    tldr: ["Use <b> & more.", "Second."],
  })
  const { html } = mail
  assertStringIncludes(html, "https://antonshubin.com/img/email/anton-96.png")
  assertStringIncludes(html, ">Anton Shubin<")
  assertStringIncludes(
    html,
    'src="https://antonshubin.com/img/blog/a-test-post/cover-mail.jpg" alt="A dashboard"',
  )
  assertStringIncludes(html, "Why I wrote &lt;this&gt;.")
  assertStringIncludes(html, ">In short<")
  assertStringIncludes(html, "<li")
  assertStringIncludes(html, "Use &lt;b&gt; &amp; more.")
  assertEquals(html.includes("<b>"), false)
  assertStringIncludes(html, "Read the article · 3 min")
  assertEquals(html.includes("P.S."), false)
  assertEquals(html.includes("Book a free 30-minute call"), false)
  assertStringIncludes(html, "{{unsubscribe-link}}")
  assertEquals(html.split("Read the article").length - 1, 1)
  const order = [
    "<img",
    "Anton Shubin",
    "Why I wrote",
    "In short",
    "Read the article",
    "Reply to this email",
  ]
    .map((needle) => html.indexOf(needle))
  assertEquals(order, [...order].sort((x, y) => x - y))
  assertEquals(order.includes(-1), false)
})

Deno.test("the newsletter subject is the post title alone and the body never repeats it as a heading", async () => {
  const mail = await announcementFor(ARTICLE)
  assertEquals(mail.subject, "A <test> post")
  assertEquals(/<h[1-6][^>]*>[^<]*A &lt;test&gt; post/.test(mail.html), false)
  assertEquals(mail.text.includes("A <test> post"), false)
})

Deno.test("the newsletter's hidden preview line is the first TL;DR line, and the plain-text part holds the same letter", async () => {
  const mail = await announcementFor(ARTICLE)
  assertEquals(
    mail.html.indexOf("One point.") < mail.html.indexOf("Anton Shubin"),
    true,
  )
  assertStringIncludes(mail.html, "display:none")
  assertStringIncludes(mail.text, "IN SHORT")
  assertStringIncludes(mail.text, "- One point.\n- Another point.")
  assertStringIncludes(
    mail.text,
    "Read the article · 3 min:\nhttps://antonshubin.com/blog/a-test-post?",
  )
  assertStringIncludes(
    mail.text,
    "Reply to this email: it comes straight to me.",
  )
  assertStringIncludes(mail.text, "Unsubscribe: {{unsubscribe-link}}")
})

Deno.test("the Dev.to article body starts with the intro, then the TL;DR, then the project's links, then the post", async () => {
  const post: Post = {
    ...POST,
    article: {
      ...ARTICLE,
      intro: "Why this exists.",
      relatedTool: "preact-components",
    },
  }
  const r = fakes({ readPost: () => Promise.resolve(post) })
  await publishBlog(DEFAULT_RUN, r.deps)
  const body = r.devTo[0].body
  const tldr = body.indexOf("- Another point.")
  const links = body.indexOf("https://github.com/")
  assertEquals(
    body.startsWith("Why this exists.\n\n**TL;DR**\n\n- One point."),
    true,
  )
  assertEquals(
    tldr > 0 && tldr < links && links < body.indexOf("Body text."),
    true,
  )
})

Deno.test("the Dev.to article gets the post's coverImage", async () => {
  const post: Post = {
    ...POST,
    article: { ...ARTICLE, coverImage: "/img/blog/another-post/cover.png" },
  }
  const r = fakes({ readPost: () => Promise.resolve(post) })
  await publishBlog(DEFAULT_RUN, r.deps)
  assertEquals(r.devTo[0].coverImage, "/img/blog/another-post/cover.png")
})

Deno.test("every link the newsletter makes into the site is the email channel's tagged url", async () => {
  const { html, text } = await announcementFor(ARTICLE)
  const hrefs = [...html.matchAll(/href="(https:\/\/antonshubin\.com[^"]*)"/g)]
    .map((m) => m[1].replaceAll("&amp;", "&"))
  assertEquals(hrefs.length >= 3, true, hrefs.join("\n"))
  for (const href of hrefs) {
    assertStringIncludes(
      href,
      "utm_source=email&utm_medium=email&utm_campaign=a-campaign",
    )
  }
  assertEquals(
    hrefs.some((h) =>
      h.startsWith("https://antonshubin.com/blog/a-test-post?")
    ),
    true,
  )
  assertEquals(
    hrefs.some((h) => h.startsWith("https://antonshubin.com/book")),
    false,
    "the newsletter links the booking page",
  )
  for (const m of text.matchAll(/https:\/\/antonshubin\.com\S*/g)) {
    assertStringIncludes(m[0], "utm_source=email")
  }
})

Deno.test("the default run pipes the tagged announcement to the container's send", async () => {
  const r = fakes()
  assertEquals(await publishBlog(DEFAULT_RUN, r.deps), 0)
  assertEquals(r.remote.length, 1)
  assertEquals(r.remote[0].command, SEND_COMMAND)
  const sent = parsePostAnnouncement(r.remote[0].stdin)
  assertEquals(sent.slug, "a-test-post")
  assertEquals(sent.subject, "A <test> post")
  assertStringIncludes(
    sent.html,
    "utm_source=email&amp;utm_medium=email&amp;utm_campaign=a-campaign",
  )
})

Deno.test("--test-newsletter asks the container for one test copy with --test and publishes nothing on Dev.to", async () => {
  const r = fakes()
  assertEquals(await publishBlog(TEST_RUN, r.deps), 0)
  assertEquals(r.devTo.length, 0)
  assertEquals(r.remote.length, 1)
  assertEquals(
    r.remote[0].command,
    `${SEND_COMMAND} --test`,
  )
  assertEquals(parsePostAnnouncement(r.remote[0].stdin).slug, "a-test-post")
})

Deno.test("--preview writes the HTML and the plain text beside it, needs no live post and sends nothing", async () => {
  const r = fakes({ status: 404 })
  assertEquals(
    await publishBlog({ ...DEFAULT_RUN, preview: "out/mail.html" }, r.deps),
    0,
  )
  assertEquals(Object.keys(r.writes).sort(), ["out/mail.html", "out/mail.txt"])
  assertStringIncludes(r.writes["out/mail.html"], "<!doctype html>")
  assertStringIncludes(r.writes["out/mail.txt"], "IN SHORT")
  assertEquals(r.fetched, [])
  assertEquals(r.devTo.length, 0)
  assertEquals(r.remote.length, 0)
})

Deno.test("a refused or failed test send exits with the remote's code", async () => {
  const r = fakes({ remoteCode: 1 })
  assertEquals(await publishBlog(TEST_RUN, r.deps), 1)
  assertStringIncludes(r.err.join("\n"), "exited with 1")
})

Deno.test("readPost takes the campaign from the post's utmCampaign, else its slug", async () => {
  const dir = await Deno.makeTempDir()
  try {
    await Deno.writeTextFile(
      `${dir}/a-test-post.md`,
      `---\ntitle: "A test post"\nutmCampaign: "tagged-campaign"\n---\n\nBody text.\n`,
    )
    const other = { ...ARTICLE, slug: "old-post" }
    await Deno.writeTextFile(
      `${dir}/old-post.md`,
      "Old body without front matter.\n",
    )

    const tagged = await readPost("a-test-post", [ARTICLE, other], dir)
    assertEquals(tagged.campaign, "tagged-campaign")
    assertEquals(tagged.body, "Body text.")

    const r = fakes({ readPost: () => Promise.resolve(tagged) })
    await publishBlog(DEFAULT_RUN, r.deps)
    assertEquals(r.devTo[0].campaign, "tagged-campaign")

    const old = await readPost("old-post", [ARTICLE, other], dir)
    assertEquals(old.campaign, "old-post")
    assertEquals(old.body, "Old body without front matter.")
  } finally {
    await Deno.remove(dir, { recursive: true })
  }
})

Deno.test("readPost names a missing data entry and a missing post file", async () => {
  const dir = await Deno.makeTempDir()
  try {
    const noEntry = await readPost("nope", [ARTICLE], dir).catch((e) =>
      e.message
    )
    assertStringIncludes(noEntry, `No blogArticles entry for "nope"`)
    const noFile = await readPost("a-test-post", [ARTICLE], dir).catch((e) =>
      e.message
    )
    assertStringIncludes(noFile, `No post at ${dir}/a-test-post.md`)
  } finally {
    await Deno.remove(dir, { recursive: true })
  }
})

/** Every file under `dir` with its contents, for a before/after comparison. */
async function snapshot(dir: string): Promise<Record<string, string>> {
  const files: Record<string, string> = {}
  for await (const entry of Deno.readDir(dir)) {
    const path = `${dir}/${entry.name}`
    files[path] = entry.isFile
      ? await Deno.readTextFile(path)
      : `<${entry.isDirectory ? "dir" : "other"}>`
  }
  return files
}

Deno.test("a full run writes nothing to lib/data.ts or content/blog", async () => {
  const before = {
    data: await Deno.readTextFile("lib/data.ts"),
    blog: await snapshot("content/blog"),
  }
  const r = fakes({ readPost: (slug) => readPost(slug) })
  assertEquals(await publishBlog({ slug: "ship-it-today" }, r.deps), 0)
  assertEquals(
    await publishBlog({ slug: "ship-it-today", testNewsletter: true }, r.deps),
    0,
  )
  assertEquals(r.devTo.length, 1)
  assertEquals(await Deno.readTextFile("lib/data.ts"), before.data)
  assertEquals(await snapshot("content/blog"), before.blog)
})

Deno.test("parsePublishArgs takes a slug and one of --test-newsletter and --preview <file>, and rejects anything else", () => {
  assertEquals(parsePublishArgs(["a-post"]), { slug: "a-post" })
  assertEquals(parsePublishArgs(["a-post", "--test-newsletter"]), {
    slug: "a-post",
    testNewsletter: true,
  })
  assertEquals(parsePublishArgs(["--preview", "m.html", "a-post"]), {
    slug: "a-post",
    preview: "m.html",
  })
  assertThrows(
    () => parsePublishArgs(["a-post", "--send-newsletter"]),
    Error,
    "Unknown option --send-newsletter",
  )
  assertThrows(() => parsePublishArgs([]), Error, "Usage")
  assertThrows(
    () => parsePublishArgs(["a-post", "--send"]),
    Error,
    "Unknown option --send",
  )
  assertThrows(
    () => parsePublishArgs(["a-post", "b-post"]),
    Error,
    "Unexpected argument b-post",
  )
  assertThrows(
    () => parsePublishArgs(["a-post", "--preview"]),
    Error,
    "--preview needs a file name",
  )
  assertThrows(
    () =>
      parsePublishArgs(["a-post", "--test-newsletter", "--preview", "m.html"]),
    Error,
    "Pick one",
  )
})

Deno.test("parsePublishArgs takes --send-old-post with the default run only", () => {
  assertEquals(parsePublishArgs(["a-post", "--send-old-post"]), {
    slug: "a-post",
    sendOldPost: true,
  })
  assertThrows(
    () => parsePublishArgs(["a-post", "--send-old-post", "--test-newsletter"]),
    Error,
    "Pick one of --send-old-post and --test-newsletter",
  )
  assertThrows(
    () =>
      parsePublishArgs(["--send-old-post", "a-post", "--preview", "m.html"]),
    Error,
    "Pick one of --send-old-post and --preview",
  )
})

Deno.test("parsePostAnnouncement rejects a missing html part, an empty subject and a slug that is not kebab-case", () => {
  assertThrows(
    () =>
      parsePostAnnouncement(
        JSON.stringify({ slug: "a", subject: "s", text: "t" }),
      ),
    Error,
    `"html"`,
  )
  assertThrows(
    () =>
      parsePostAnnouncement(
        JSON.stringify({ slug: "a", subject: "", html: "h", text: "t" }),
      ),
    Error,
    `"subject"`,
  )
  assertThrows(
    () =>
      parsePostAnnouncement(
        JSON.stringify({ slug: "../x", subject: "s", html: "h", text: "t" }),
      ),
    Error,
    "kebab-case",
  )
})
