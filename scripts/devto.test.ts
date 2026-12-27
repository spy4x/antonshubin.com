import { assert, assertEquals, assertThrows } from "jsr:@std/assert@^1.0.0"
import { fromFileUrl } from "@std/path"
import {
  absolutizeSiteUrls,
  buildDevToPayload,
  DEVTO_TIMEOUT_MS,
  devToApiKey,
  type DevToArticlePayload,
  devToOpening,
  publishOnDevTo,
} from "./devto.ts"
import { type BlogArticle, blogArticles } from "@/lib/data.ts"
import { findTool, repoUrl } from "@/lib/tools.ts"

/** One request the stubbed Dev.to API received. */
interface DevToCall {
  method: string
  url: string
  body?: DevToArticlePayload
  apiKey: string | null
}

/**
 * Replaces `fetch` with a fake Dev.to API whose `/articles/me/all` answers
 * `mine` (or `listStatus` with no list), and records every request. Returns
 * the calls and a `restore()` for `finally`.
 */
function stubDevTo(
  mine: unknown = [],
  listStatus = 200,
): { calls: DevToCall[]; restore: () => void } {
  const originalFetch = globalThis.fetch
  const calls: DevToCall[] = []
  globalThis.fetch = ((url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET"
    calls.push({
      method,
      url,
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
      apiKey: new Headers(init?.headers).get("api-key"),
    })
    if (method === "GET") {
      return Promise.resolve(
        listStatus === 200
          ? Response.json(mine)
          : new Response("nope", { status: listStatus }),
      )
    }
    return Promise.resolve(new Response("{}", { status: 201 }))
  }) as typeof fetch
  return { calls, restore: () => globalThis.fetch = originalFetch }
}

const FOOTER_START = "\n\n---\n\n_First published on "

/** The post body as sent, without the "First published" footer. */
function bodyOf(payload: DevToArticlePayload): string {
  const md = payload.article.body_markdown
  const at = md.lastIndexOf(FOOTER_START)
  if (at === -1) throw new Error(`no "First published" footer in: ${md}`)
  return md.slice(0, at)
}

/** The last non-empty line of the body sent to Dev.to. */
function lastLine(payload: DevToArticlePayload): string {
  return payload.article.body_markdown.trimEnd().split("\n").at(-1) ?? ""
}

Deno.test("buildDevToPayload publishes the article with a clean, untagged canonical url", () => {
  const payload = buildDevToPayload(
    "rostok launch post",
    "rostok-self-hosted-scaffolder",
    "body text",
  )
  assertEquals(payload.article.title, "rostok launch post")
  assertEquals(bodyOf(payload), "body text")
  assertEquals(payload.article.published, true)
  assertEquals(
    payload.article.canonical_url,
    "https://antonshubin.com/blog/rostok-self-hosted-scaffolder",
  )
  assertEquals(payload.article.canonical_url.includes("utm_"), false)
})

Deno.test("the draft ends with a First published line linking back with the devto tags and the campaign", () => {
  const payload = buildDevToPayload(
    "Opus 5.5 vs Sonnet 5",
    "opus-5-5-vs-sonnet-5-agent-costs",
    "body text",
    "opus55-vs-sonnet5",
  )
  assertEquals(
    lastLine(payload),
    "_First published on [antonshubin.com](https://antonshubin.com/blog/opus-5-5-vs-sonnet-5-agent-costs" +
      "?utm_source=devto&utm_medium=blog&utm_campaign=opus55-vs-sonnet5)._",
  )
})

Deno.test("the First published line's campaign defaults to the post's slug", () => {
  const payload = buildDevToPayload("title", "ship-it-today", "body text")
  assertEquals(
    lastLine(payload).includes("utm_campaign=ship-it-today)"),
    true,
    lastLine(payload),
  )
})

Deno.test("buildDevToPayload rewrites a site-relative image path to an absolute url", () => {
  const payload = buildDevToPayload(
    "post title",
    "post-slug",
    "before ![alt text](/img/blog/x.png) after",
  )
  assertEquals(
    bodyOf(payload),
    "before ![alt text](https://antonshubin.com/img/blog/x.png) after",
  )
})

Deno.test("buildDevToPayload rewrites a site-relative link to an absolute url", () => {
  const payload = buildDevToPayload(
    "post title",
    "post-slug",
    "just text, and a [text](/blog/x) with no image",
  )
  assertEquals(
    bodyOf(payload),
    "just text, and a [text](https://antonshubin.com/blog/x) with no image",
  )
})

Deno.test("absolutizeSiteUrls keeps the query, fragment, title and angle bracket of a rewritten link", () => {
  const body = [
    '[home](/) [part](/#how) [q](/a?b=1#c "Title")',
    "[spaced](</a b>) ![img](</img/a b.png>)",
  ].join("\n")
  const expected = [
    "[home](https://antonshubin.com/) [part](https://antonshubin.com/#how) " +
    '[q](https://antonshubin.com/a?b=1#c "Title")',
    "[spaced](<https://antonshubin.com/a b>) " +
    "![img](<https://antonshubin.com/img/a b.png>)",
  ].join("\n")
  assertEquals(absolutizeSiteUrls(body), expected)
})

Deno.test("absolutizeSiteUrls rewrites both the image and the link of a linked image", () => {
  assertEquals(
    absolutizeSiteUrls("[![a](/i.png)](/x)"),
    "[![a](https://antonshubin.com/i.png)](https://antonshubin.com/x)",
  )
})

Deno.test("absolutizeSiteUrls leaves a destination that is not a path on this site as written", () => {
  const body = [
    "[a](#x) [b](//host/x) [c](https://example.com/x)",
    "[d](mailto:a@example.com) [e](img/x) [f](<//host/x>)",
    "[g]: //host/x",
  ].join("\n")
  assertEquals(absolutizeSiteUrls(body), body)
})

Deno.test("absolutizeSiteUrls rewrites a site-relative reference definition and leaves an absolute one", () => {
  const body = [
    "[wna]: /why-not-just-ai",
    '   [b]: </b> "Title"',
    "[c]: https://example.com/c",
  ].join("\n")
  const expected = [
    "[wna]: https://antonshubin.com/why-not-just-ai",
    '   [b]: <https://antonshubin.com/b> "Title"',
    "[c]: https://example.com/c",
  ].join("\n")
  assertEquals(absolutizeSiteUrls(body), expected)
})

Deno.test("absolutizeSiteUrls leaves a definition indented by four spaces as written", () => {
  const body = "    [d]: /d"
  assertEquals(absolutizeSiteUrls(body), body)
})

Deno.test("absolutizeSiteUrls leaves a link and a reference definition inside a fence untouched", () => {
  const body = [
    "[text](/blog/x)",
    "```md",
    "[text](/blog/x)",
    "[ref]: /blog/x",
    "```",
    "[ref]: /blog/x",
  ].join("\n")
  const expected = [
    "[text](https://antonshubin.com/blog/x)",
    "```md",
    "[text](/blog/x)",
    "[ref]: /blog/x",
    "```",
    "[ref]: https://antonshubin.com/blog/x",
  ].join("\n")
  assertEquals(absolutizeSiteUrls(body), expected)
})

Deno.test("buildDevToPayload leaves an already-absolute image url alone", () => {
  const body = "![alt](https://cdn.example.com/img/x.png)"
  const payload = buildDevToPayload("post title", "post-slug", body)
  assertEquals(bodyOf(payload), body)
})

Deno.test("buildDevToPayload rewrites images to the same origin as canonical_url", () => {
  const payload = buildDevToPayload(
    "post title",
    "post-slug",
    "![alt](/img/blog/x.png)",
  )
  const canonicalOrigin = new URL(payload.article.canonical_url).origin
  const imageUrlMatch = payload.article.body_markdown.match(
    /\((https?:\/\/[^)]+)\)/,
  )
  assertEquals(imageUrlMatch !== null, true)
  const imageOrigin = new URL(imageUrlMatch![1]).origin
  assertEquals(imageOrigin, canonicalOrigin)
})

Deno.test("absolutizeSiteUrls leaves a protocol-relative image url alone", () => {
  const body = "![alt](//cdn.example.com/img/x.png)"
  assertEquals(absolutizeSiteUrls(body), body)
})

Deno.test("absolutizeSiteUrls leaves a data uri image alone", () => {
  const body = "![alt](data:image/png;base64,AAAA)"
  assertEquals(absolutizeSiteUrls(body), body)
})

Deno.test("absolutizeSiteUrls leaves a relative, non-rooted image path alone", () => {
  const body = "![alt](img/x.png)"
  assertEquals(absolutizeSiteUrls(body), body)
})

Deno.test("absolutizeSiteUrls rewrites an image whose alt text contains a bracket", () => {
  const body = "![a [b] c](/img/blog/x.png)"
  assertEquals(
    absolutizeSiteUrls(body),
    "![a [b] c](https://antonshubin.com/img/blog/x.png)",
  )
})

Deno.test("absolutizeSiteUrls rewrites an image whose alt text nests brackets two levels deep", () => {
  const body = "![a [b [c] d] e](/img/blog/x.png)"
  assertEquals(
    absolutizeSiteUrls(body),
    "![a [b [c] d] e](https://antonshubin.com/img/blog/x.png)",
  )
})

Deno.test("absolutizeSiteUrls leaves an image inside a ``` fence untouched but still rewrites one outside it", () => {
  const body = [
    "before ![alt](/img/blog/a.png) after",
    "```",
    "![alt](/img/blog/b.png)",
    "```",
  ].join("\n")
  const expected = [
    "before ![alt](https://antonshubin.com/img/blog/a.png) after",
    "```",
    "![alt](/img/blog/b.png)",
    "```",
  ].join("\n")
  assertEquals(absolutizeSiteUrls(body), expected)
})

Deno.test("absolutizeSiteUrls leaves an image inside a ~~~ fence untouched but still rewrites one outside it", () => {
  const body = [
    "before ![alt](/img/blog/a.png) after",
    "~~~",
    "![alt](/img/blog/b.png)",
    "~~~",
  ].join("\n")
  const expected = [
    "before ![alt](https://antonshubin.com/img/blog/a.png) after",
    "~~~",
    "![alt](/img/blog/b.png)",
    "~~~",
  ].join("\n")
  assertEquals(absolutizeSiteUrls(body), expected)
})

Deno.test("absolutizeSiteUrls treats a shorter fence line inside a longer fence as fenced content", () => {
  const body = [
    "````",
    "```",
    "![alt](/img/blog/x.png)",
    "````",
    "after ![alt](/img/blog/y.png)",
  ].join("\n")
  const expected = [
    "````",
    "```",
    "![alt](/img/blog/x.png)",
    "````",
    "after ![alt](https://antonshubin.com/img/blog/y.png)",
  ].join("\n")
  assertEquals(absolutizeSiteUrls(body), expected)
})

Deno.test("absolutizeSiteUrls leaves an image inside an unclosed fence untouched to the end of the document", () => {
  const body = [
    "before ![alt](/img/blog/a.png) after",
    "```md",
    "![alt](/img/blog/b.png)",
  ].join("\n")
  const expected = [
    "before ![alt](https://antonshubin.com/img/blog/a.png) after",
    "```md",
    "![alt](/img/blog/b.png)",
  ].join("\n")
  assertEquals(absolutizeSiteUrls(body), expected)
})

Deno.test("absolutizeSiteUrls rewrites an image again once a fence has closed", () => {
  const body = [
    "```",
    "![alt](/img/blog/a.png)",
    "```",
    "![alt](/img/blog/b.png)",
  ].join("\n")
  const expected = [
    "```",
    "![alt](/img/blog/a.png)",
    "```",
    "![alt](https://antonshubin.com/img/blog/b.png)",
  ].join("\n")
  assertEquals(absolutizeSiteUrls(body), expected)
})

Deno.test("absolutizeSiteUrls treats a fence indented by three spaces as a real fence", () => {
  const body = [
    "   ```",
    "![alt](/img/blog/x.png)",
    "```",
  ].join("\n")
  assertEquals(absolutizeSiteUrls(body), body)
})

Deno.test("absolutizeSiteUrls does not treat a fence indented by four spaces as a fence", () => {
  const body = [
    "    ```",
    "![alt](/img/blog/x.png)",
    "```",
  ].join("\n")
  const expected = [
    "    ```",
    "![alt](https://antonshubin.com/img/blog/x.png)",
    "```",
  ].join("\n")
  assertEquals(absolutizeSiteUrls(body), expected)
})

Deno.test("absolutizeSiteUrls does not close a fence on a delimiter line followed by text", () => {
  const body = [
    "```",
    "``` not actually closing",
    "![alt](/img/blog/x.png)",
    "```",
  ].join("\n")
  assertEquals(absolutizeSiteUrls(body), body)
})

Deno.test("absolutizeSiteUrls does not let a ~~~ line close a ``` fence", () => {
  const body = [
    "```",
    "~~~",
    "![alt](/img/blog/x.png)",
    "```",
  ].join("\n")
  assertEquals(absolutizeSiteUrls(body), body)
})

Deno.test("absolutizeSiteUrls does not treat two backticks as a fence delimiter", () => {
  const body = [
    "``",
    "![alt](/img/blog/x.png)",
  ].join("\n")
  const expected = [
    "``",
    "![alt](https://antonshubin.com/img/blog/x.png)",
  ].join("\n")
  assertEquals(absolutizeSiteUrls(body), expected)
})

Deno.test("absolutizeSiteUrls leaves a fence indented under a numbered step untouched and rewrites the link after it", () => {
  const body = [
    "1. step",
    "",
    "    ```md",
    "    [a](/in)",
    "    ```",
    "",
    "[b](/after)",
  ].join("\n")
  assertEquals(
    absolutizeSiteUrls(body),
    body.replace("/after", "https://antonshubin.com/after"),
  )
})

Deno.test("absolutizeSiteUrls leaves a fence in a quote untouched and rewrites the link after it", () => {
  const body = [
    "> ```md",
    "> [a](/in)",
    "> ```",
    ">",
    "> [b](/after)",
  ].join("\n")
  assertEquals(
    absolutizeSiteUrls(body),
    body.replace("/after", "https://antonshubin.com/after"),
  )
})

Deno.test("absolutizeSiteUrls leaves a fence opened on a bullet's own line untouched and rewrites the link after it", () => {
  const body = [
    "- ```md",
    "  [a](/in)",
    "  ```",
    "",
    "[b](/after)",
  ].join("\n")
  assertEquals(
    absolutizeSiteUrls(body),
    body.replace("/after", "https://antonshubin.com/after"),
  )
})

Deno.test("absolutizeSiteUrls leaves a link and a definition in a fence of a quoted list untouched", () => {
  const body = [
    "> - item",
    ">",
    ">   ```md",
    ">   [a](/in)",
    ">   [r]: /in",
    ">   ```",
    ">",
    "> [b](/after)",
  ].join("\n")
  assertEquals(
    absolutizeSiteUrls(body),
    body.replace("/after", "https://antonshubin.com/after"),
  )
})

Deno.test("absolutizeSiteUrls ends an unclosed fence where its quote or list item ends", () => {
  const body = [
    "> ```",
    "> [a](/in)",
    "",
    "[b](/after)",
    "",
    "- ```",
    "  [c](/in)",
    "",
    "[d](/after)",
  ].join("\n")
  assertEquals(
    absolutizeSiteUrls(body),
    body.replaceAll("/after", "https://antonshubin.com/after"),
  )
})

Deno.test("absolutizeSiteUrls rewrites a reference definition in a quote or a list item", () => {
  assertEquals(
    absolutizeSiteUrls("> [r]: /x\n\n- [s]: /y\n\n1. > [t]: </z>"),
    "> [r]: https://antonshubin.com/x\n\n" +
      "- [s]: https://antonshubin.com/y\n\n" +
      "1. > [t]: <https://antonshubin.com/z>",
  )
})

Deno.test("absolutizeSiteUrls leaves a link in an indented code block untouched", () => {
  const body = "text\n\n    [a](/x)"
  assertEquals(absolutizeSiteUrls(body), body)
})

Deno.test("absolutizeSiteUrls rewrites a link in list text but not the same line in a later code block", () => {
  assertEquals(
    absolutizeSiteUrls("- [a](/x)\n\n      [a](/x)"),
    "- [a](https://antonshubin.com/x)\n\n      [a](/x)",
  )
})

Deno.test("absolutizeSiteUrls never rewrites an image written in the opening fence line's info string", () => {
  const body = [
    "```md ![alt](/img/blog/x.png)",
    "content",
    "```",
  ].join("\n")
  assertEquals(absolutizeSiteUrls(body), body)
})

Deno.test("absolutizeSiteUrls rewrites the plain link left by an unmatched opening bracket in alt text", () => {
  // CommonMark reads this as the text `![a ` followed by a link.
  assertEquals(
    absolutizeSiteUrls("![a [b](/img/x.png)"),
    "![a [b](https://antonshubin.com/img/x.png)",
  )
})

Deno.test("absolutizeSiteUrls rewrites two destinations on one line", () => {
  assertEquals(
    absolutizeSiteUrls("![a [b](/img/x.png) and ![c](/img/y.png)"),
    "![a [b](https://antonshubin.com/img/x.png) and " +
      "![c](https://antonshubin.com/img/y.png)",
  )
})

Deno.test("publishOnDevTo skips the network call and reports failure without throwing when DEVTO_API_KEY is unset", async () => {
  const stub = stubDevTo()
  try {
    // An empty key stands for "none in the environment or .env.deploy".
    assertEquals(
      await publishOnDevTo("title", "slug", "body", "slug", undefined, ""),
      false,
    )
    assertEquals(stub.calls.length, 0)
  } finally {
    stub.restore()
  }
})

Deno.test("publishOnDevTo reports failure instead of throwing when the request fails", async () => {
  const originalFetch = globalThis.fetch
  globalThis.fetch =
    (() =>
      Promise.resolve(new Response("nope", { status: 500 }))) as typeof fetch
  try {
    // Must resolve, not reject: a failed Dev.to publish never blocks the newsletter.
    assertEquals(
      await publishOnDevTo("title", "slug", "body", "slug", undefined, "k"),
      false,
    )
  } finally {
    globalThis.fetch = originalFetch
  }
})

Deno.test("publishOnDevTo sends the article's campaign in the First published link", async () => {
  const stub = stubDevTo()
  try {
    await publishOnDevTo(
      "title",
      "some-post",
      "body",
      "some-campaign",
      undefined,
      "test-key",
    )
    const sent = stub.calls.find((c) => c.method === "POST")?.body
    assertEquals(
      sent !== undefined &&
        lastLine(sent).includes("utm_campaign=some-campaign)"),
      true,
    )
    assertEquals(
      sent?.article.canonical_url,
      "https://antonshubin.com/blog/some-post",
    )
  } finally {
    stub.restore()
  }
})

Deno.test("publishOnDevTo creates a published article when none of mine has the post's canonical url", async () => {
  const stub = stubDevTo([
    {
      id: 7,
      canonical_url: "https://antonshubin.com/blog/other-post",
      published: false,
    },
    { id: 8, canonical_url: null, published: false },
  ])
  try {
    assertEquals(
      await publishOnDevTo("title", "a-post", "body", "a-post", undefined, "k"),
      true,
    )
    assertEquals(stub.calls.map((c) => `${c.method} ${c.url}`), [
      "GET https://dev.to/api/articles/me/all?per_page=1000",
      "POST https://dev.to/api/articles",
    ])
    assertEquals(stub.calls[1].body?.article.published, true)
    assertEquals(stub.calls.every((c) => c.apiKey === "k"), true)
  } finally {
    stub.restore()
  }
})

Deno.test("publishOnDevTo publishes my unpublished article with the same canonical url instead of making a second", async () => {
  const stub = stubDevTo([
    {
      id: 7,
      canonical_url: "https://antonshubin.com/blog/other-post",
      published: false,
    },
    {
      id: 42,
      canonical_url: "https://antonshubin.com/blog/a-post",
      published: false,
    },
  ])
  try {
    await publishOnDevTo(
      "New title",
      "a-post",
      "body",
      "a-post",
      undefined,
      "k",
    )
    assertEquals(stub.calls.map((c) => `${c.method} ${c.url}`), [
      "GET https://dev.to/api/articles/me/all?per_page=1000",
      "PUT https://dev.to/api/articles/42",
    ])
    assertEquals(stub.calls[1].body?.article.title, "New title")
    assertEquals(stub.calls[1].body?.article.published, true)
  } finally {
    stub.restore()
  }
})

Deno.test("publishOnDevTo updates a post already published on Dev.to in place instead of making a second", async () => {
  const stub = stubDevTo([
    {
      id: 42,
      canonical_url: "https://antonshubin.com/blog/a-post",
      published: true,
    },
  ])
  try {
    assertEquals(
      await publishOnDevTo("title", "a-post", "body", "a-post", undefined, "k"),
      true,
    )
    assertEquals(stub.calls.map((c) => `${c.method} ${c.url}`), [
      "GET https://dev.to/api/articles/me/all?per_page=1000",
      "PUT https://dev.to/api/articles/42",
    ])
    assertEquals(stub.calls[1].body?.article.published, true)
  } finally {
    stub.restore()
  }
})

Deno.test("publishOnDevTo creates nothing and reports failure when it cannot list my articles", async () => {
  const answers: [unknown, number][] = [[[], 500], [{ error: "odd" }, 200]]
  for (const [mine, status] of answers) {
    const stub = stubDevTo(mine, status)
    try {
      const ok = await publishOnDevTo(
        "title",
        "a-post",
        "body",
        "a-post",
        undefined,
        "k",
      )
      assertEquals(ok, false, String(status))
      assertEquals(stub.calls.map((c) => c.method), ["GET"], String(status))
    } finally {
      stub.restore()
    }
  }
})

for (
  const [stalled, request, limited] of [
    ["GET", "list", [30_000]],
    ["POST", "create", [30_000, 30_000]],
  ] as const
) {
  Deno.test(`publishOnDevTo drops a stalled ${request} request after 30 seconds, warns and reports failure`, async () => {
    const originalFetch = globalThis.fetch
    const originalTimeout = AbortSignal.timeout
    const originalWarn = console.warn
    const limits: number[] = []
    const controllers: AbortController[] = []
    const passed: (AbortSignal | null | undefined)[] = []
    const warnings: string[] = []
    const reached = Promise.withResolvers<void>()
    AbortSignal.timeout = (ms: number) => {
      limits.push(ms)
      const controller = new AbortController()
      controllers.push(controller)
      return controller.signal
    }
    // The stalled request never answers, but rejects when its signal aborts.
    globalThis.fetch = ((_: string, init?: RequestInit) => {
      passed.push(init?.signal)
      if ((init?.method ?? "GET") !== stalled) {
        return Promise.resolve(Response.json([]))
      }
      reached.resolve()
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener(
          "abort",
          () => reject(new Error("aborted")),
        )
      })
    }) as typeof fetch
    console.warn = (line: string) => warnings.push(line)
    try {
      const done = publishOnDevTo("t", "s", "body", "s", undefined, "k")
      await reached.promise
      // Asserted before awaiting: without a limit `done` would never settle.
      assertEquals(limits, [...limited])
      assert(passed.every((signal, i) => signal === controllers[i].signal))
      assertEquals(DEVTO_TIMEOUT_MS, 30_000)
      controllers.at(-1)!.abort()
      assertEquals(await done, false)
      assertEquals(warnings, ["  ⚠ Dev.to publish failed: aborted"])
    } finally {
      globalThis.fetch = originalFetch
      AbortSignal.timeout = originalTimeout
      console.warn = originalWarn
    }
  })
}

Deno.test("publishOnDevTo sends the post's cover as an absolute main_image", async () => {
  const stub = stubDevTo()
  try {
    await publishOnDevTo(
      "title",
      "a-post",
      "body",
      "a-post",
      "/img/blog/a-post/cover.png",
      "k",
    )
    assertEquals(
      stub.calls[1].body?.article.main_image,
      "https://antonshubin.com/img/blog/a-post/cover.png",
    )
  } finally {
    stub.restore()
  }
})

Deno.test("buildDevToPayload sends no main_image for a post without a cover", () => {
  const payload = buildDevToPayload("title", "a-post", "body")
  assertEquals("main_image" in payload.article, false)
})

Deno.test("devToApiKey reads the key from .env.deploy when the environment has none", () => {
  // "" stands for an environment without the key: `undefined` would make the
  // default read the real env, which the test files beside this one share.
  assertEquals(
    devToApiKey(() => "# comment\nDEVTO_API_KEY=from-file\n", ""),
    "from-file",
  )
  assertEquals(devToApiKey(() => "DEVTO_API_KEY=\n", ""), undefined)
  assertEquals(
    devToApiKey(() => {
      throw new Deno.errors.NotFound()
    }, ""),
    undefined,
  )
  assertEquals(
    devToApiKey(() => "DEVTO_API_KEY=from-file\n", "from-env"),
    "from-env",
  )
})

Deno.test("publishOnDevTo sends the key from .env.deploy when the environment has none", async () => {
  const dir = await Deno.makeTempDir()
  const stub = stubDevTo()
  try {
    // An absolute path, not `Deno.chdir`: the working directory is shared by
    // every test file in the process.
    const file = `${dir}/.env.deploy`
    await Deno.writeTextFile(file, "DEVTO_API_KEY=dummy-key\n")
    const key = devToApiKey(() => Deno.readTextFileSync(file), "")
    await publishOnDevTo("title", "slug", "body", undefined, undefined, key)
    assertEquals(stub.calls.map((c) => c.apiKey), ["dummy-key", "dummy-key"])
  } finally {
    stub.restore()
    await Deno.remove(dir, { recursive: true })
  }
})

Deno.test("devToApiKey reads .env.deploy in the working directory by default", async () => {
  const dir = await Deno.makeTempDir()
  try {
    await Deno.writeTextFile(`${dir}/.env.deploy`, "DEVTO_API_KEY=dummy-key\n")
    // A child process, because the working directory and the environment are
    // shared by every test file in this process. Importing devto.ts loads the
    // posts from `content/` and checks their covers in `static/`, both in the
    // working directory, so the temporary directory links to the repository's.
    const root = new URL("..", import.meta.url)
    for (const name of ["content", "static"]) {
      await Deno.symlink(fromFileUrl(new URL(name, root)), `${dir}/${name}`)
    }
    const env = Deno.env.toObject()
    delete env.DEVTO_API_KEY
    const { code, stdout, stderr } = await new Deno.Command(Deno.execPath(), {
      args: [
        "eval",
        `--config=${fromFileUrl(new URL("deno.json", root))}`,
        `import { devToApiKey } from "${new URL("scripts/devto.ts", root).href}"
        console.log(devToApiKey())`,
      ],
      cwd: dir,
      env,
      clearEnv: true,
    }).output()
    const err = new TextDecoder().decode(stderr)
    assertEquals(code, 0, err)
    assertEquals(new TextDecoder().decode(stdout).trim(), "dummy-key", err)
  } finally {
    await Deno.remove(dir, { recursive: true })
  }
})

const OPENING_ARTICLE: BlogArticle = {
  title: "A post",
  slug: "a-post",
  description: "About it",
  tldr: ["First point.", "Second point."],
  readTime: 3,
  publishedAt: "2026-09-30",
  topic: "founders",
  coverImage: "/img/blog/a-post/cover.png",
  coverAlt: "A cover",
  coverSize: { width: 1000, height: 420 },
}

Deno.test("the Dev.to opening is the intro, then the TL;DR lines and, for a post without a project, nothing else", () => {
  assertEquals(
    devToOpening({ ...OPENING_ARTICLE, intro: "Why I wrote it." }),
    "Why I wrote it.\n\n**TL;DR**\n\n- First point.\n- Second point.",
  )
})

Deno.test("the Dev.to opening of an older post, with no intro, opens with its description", () => {
  assertEquals(
    devToOpening(OPENING_ARTICLE),
    "About it\n\n**TL;DR**\n\n- First point.\n- Second point.",
  )
})

Deno.test("the Dev.to opening for a project post adds its live and repository links straight to the project", () => {
  const tool = findTool("preact-components")!
  const opening = devToOpening({
    ...OPENING_ARTICLE,
    relatedTool: "preact-components",
  })
  const parts = opening.split("\n\n")
  assertEquals(parts.length, 4)
  assertEquals(parts[1], "**TL;DR**")
  assertEquals(
    parts[3],
    `**${tool.name}**: Live: [${tool.live!.label}](${
      tool.live!.href
    }) · Code: [${repoUrl(tool)!.replace("https://", "")}](${repoUrl(tool)})`,
  )
  assertEquals(tool.live!.href, "https://ui.antonshubin.com")
  assertEquals(
    opening.replaceAll("https://ui.antonshubin.com", "").includes(
      "antonshubin.com",
    ),
    false,
  )
})

Deno.test("the Dev.to opening turns a live link on this site into a full address", () => {
  const mig = blogArticles.find((a) =>
    a.slug === "mig-tiny-self-hosted-scheduler"
  )
  assert(mig, "the mig post exists")
  const targets = [...devToOpening(mig).matchAll(/\]\(([^)]+)\)/g)].map((m) =>
    m[1]
  )
  assert(targets.length > 0, "the mig opening has links")
  for (const target of targets) {
    assert(
      target.startsWith("https://"),
      `relative link in the opening: ${target}`,
    )
  }
})

Deno.test("buildDevToPayload never sends a raw component tag to Dev.to", () => {
  assertThrows(
    () =>
      buildDevToPayload(
        "title",
        "post-slug",
        "before\n\n<NoSuchComponent />\n\nafter",
      ),
    Error,
    `NoSuchComponent`,
  )
})
