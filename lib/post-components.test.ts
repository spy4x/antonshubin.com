// The embed mechanism for interactive components in posts (#537). The
// mechanism's tests register their own fixture component, so they do not
// depend on what the real registry holds; the tests at the end check the
// real components in the real posts.
import {
  assert,
  assertEquals,
  assertRejects,
  assertStringIncludes,
  assertThrows,
} from "jsr:@std/assert@^1.0.0"
import { type } from "arktype"
import {
  parseComponentTag,
  postComponent,
  type PostComponentRegistry,
  readComponentTag,
} from "./post-components.ts"
import { postBody, renderBlogPost, toDevToMarkdown } from "./markdown.ts"
import { h } from "preact"
import { render } from "npm:preact-render-to-string@^6.6.3"
import StepVsRateExplorer from "../islands/StepVsRateExplorer.tsx"
import { AGENT_ARMS } from "./post-math.ts"

const Fixture = () => null

/** A test-only registry: one component with a number and an optional text. */
const FIXTURES: PostComponentRegistry = {
  Gauge: postComponent({
    props: type({
      "+": "reject",
      level: "0 <= number <= 100",
      "label?": "string",
    }),
    component: Fixture,
    anchor: (p) => `gauge-${p.level}`,
    toMarkdown: (p, url) =>
      `| Level |\n| --- |\n| ${p.level} | <!-- ${url} -->`,
  }),
}

Deno.test("parseComponentTag reads JSON literals in braces and quoted text", () => {
  assertEquals(
    parseComponentTag(
      `<Gauge level={15} label="My run" marks={[10, 32]} opts={{"a b": "}"}} />`,
    ),
    {
      tag: "Gauge",
      props: {
        level: 15,
        label: "My run",
        marks: [10, 32],
        opts: { "a b": "}" },
      },
    },
  )
  assertEquals(parseComponentTag("<Gauge/>\n"), { tag: "Gauge", props: {} })
})

Deno.test("parseComponentTag rejects anything but one self-closing tag on its line", () => {
  const cases: [string, string][] = [
    ["<Gauge level={15}>", "close itself"],
    ["<Gauge level={15} /> trailing", "alone on its line"],
    ["<Gauge level=15 />", "needs a value"],
    ["<Gauge level />", "needs a value"],
    ["<Gauge level={fifteen} />", "not a JSON literal"],
    ["<Gauge level={15 />", "unclosed {"],
    ['<Gauge label="x />', "unclosed string"],
    ["<Gauge level={1} level={2} />", "given twice"],
    ["<Gauge level={1}label={2} />", "unexpected"],
  ]
  for (const [line, reason] of cases) {
    assertThrows(() => parseComponentTag(line), Error, reason, line)
  }
})

Deno.test("readComponentTag rejects a prop named after an Object.prototype member", () => {
  for (
    const name of ["constructor", "toString", "hasOwnProperty", "__proto__"]
  ) {
    const line = `<Gauge level={5} ${name}={1} />`
    const err = assertThrows(() => readComponentTag(line, "p", FIXTURES))
    assertStringIncludes(String(err), "content/blog/p.md: <Gauge>: ", line)
    assertStringIncludes(String(err), `prop "${name}"`, line)
  }
})

Deno.test("readComponentTag names the post, the tag and the reason for an unknown tag", () => {
  const err = assertThrows(() =>
    readComponentTag("<Gaueg level={1} />", "my-post", FIXTURES)
  )
  assertStringIncludes(String(err), "content/blog/my-post.md")
  assertStringIncludes(String(err), "<Gaueg>")
  assertStringIncludes(String(err), "unknown component (registered: Gauge)")
})

Deno.test("readComponentTag throws when the props fail the schema", () => {
  const cases: [string, string][] = [
    ["<Gauge level={101} />", "level must be at most 100"],
    ['<Gauge level="5" />', "level must be a number"],
    ["<Gauge />", "level must be"],
    ["<Gauge level={5} lable={1} />", "lable must be removed"],
  ]
  for (const [line, reason] of cases) {
    const err = assertThrows(() => readComponentTag(line, "p", FIXTURES))
    assertStringIncludes(String(err), "content/blog/p.md: <Gauge>: ")
    assertStringIncludes(String(err), reason, line)
  }
})

Deno.test("renderBlogPost returns the body as HTML chunks around each component, in order", async () => {
  const md = [
    "Intro paragraph.",
    "",
    '<Gauge level={10} label="first" />',
    "",
    "## Middle",
    "",
    "Between.",
    "<Gauge level={20} />",
    "After.",
  ].join("\n")
  const { segments, html } = await renderBlogPost(md, {
    slug: "p",
    components: FIXTURES,
  })
  assertEquals(segments.map((s) => s.kind), [
    "html",
    "component",
    "html",
    "component",
    "html",
  ])
  const [intro, first, middle, second, after] = segments
  assert(intro.kind === "html" && intro.html === "<p>Intro paragraph.</p>\n")
  assert(first.kind === "component" && second.kind === "component")
  assertEquals(
    [first.tag, first.anchor, first.props],
    ["Gauge", "gauge-10", { level: 10, label: "first" }],
  )
  assertEquals([second.anchor, second.props], ["gauge-20", { level: 20 }])
  assertEquals(first.entry, FIXTURES.Gauge)
  assert(middle.kind === "html" && middle.html.includes('id="middle"'))
  assert(middle.html.endsWith("<p>Between.</p>\n"))
  assert(after.kind === "html" && after.html === "<p>After.</p>\n")
  // `html` keeps the whole body for callers that want one string.
  assertEquals(html.match(/<!--post-component:[^>]*-->/g)?.length, 2)
})

Deno.test("a component tag after a closed raw HTML element renders", async () => {
  const md = [
    "<details>",
    "<summary>More</summary>",
    "",
    "Hidden text.",
    "",
    "</details>",
    "",
    "<br>",
    "",
    "<Gauge level={1} />",
  ].join("\n")
  const { segments } = await renderBlogPost(md, { components: FIXTURES })
  assertEquals(segments.map((s) => s.kind), ["html", "component"])
})

Deno.test("the placeholder text written in a post stays text: no error, no extra component", async () => {
  const md = [
    "<!--post-component:0-->",
    "",
    "<Gauge level={1} />",
    "",
    "<!--post-component:1-->",
    "",
    "`<!--post-component:0-->`",
  ].join("\n")
  const { segments } = await renderBlogPost(md, { components: FIXTURES })
  assertEquals(segments.map((s) => s.kind), ["html", "component", "html"])
  const [before, , after] = segments
  assert(before.kind === "html" && after.kind === "html")
  assertStringIncludes(before.html, "<!--post-component:0-->")
  assertStringIncludes(after.html, "<!--post-component:1-->")
  assertStringIncludes(after.html, "&lt;!--post-component:0--&gt;")
})

Deno.test("a post without a component is one HTML segment equal to its html", async () => {
  const md =
    "Text with <kbd>Ctrl</kbd>.\n\n```tsx\n<Gauge level={500} />\n```\n"
  const { segments, html } = await renderBlogPost(md, { components: FIXTURES })
  assertEquals(segments, [{ kind: "html", html }])
  assertStringIncludes(html, "&lt;Gauge level={500} /&gt;")
})

Deno.test("renderBlogPost throws on a bad tag, a nested tag or a repeated anchor", async () => {
  const cases: [string, string][] = [
    ["<Nope />", "<Nope>: unknown component"],
    ["<Gauge level={-1} />", "level must be non-negative"],
    ["- item\n\n  <Gauge level={1} />", "top level of the post"],
    ["> <Gauge level={1} />", "top level of the post"],
    [
      "<details>\n<summary>More</summary>\n\n<Gauge level={1} />\n\n</details>",
      "inside the raw HTML element <details>",
    ],
    [
      '<div class="box">\n\n<p>\n\n<Gauge level={1} />\n\n</p>\n\n</div>',
      "inside the raw HTML element <p>",
    ],
    [
      "<details>\n<summary>x</summary>\n<Gauge level={1} />\n</details>",
      "<Gauge>: a component must sit at the top level of the post, not inside the raw HTML element <details>",
    ],
    [
      "Text.\n\n<div>\n  <Gauge level={1} />\n</div>",
      "not inside the raw HTML element <div>",
    ],
    ["<Gauge level={1} />\n\n<Gauge level={1} />", 'anchor "gauge-1"'],
    ["## Gauge 1\n\n<Gauge level={1} />", 'anchor "gauge-1"'],
  ]
  for (const [md, reason] of cases) {
    let error: unknown
    try {
      await renderBlogPost(md, { slug: "bad-post", components: FIXTURES })
    } catch (err) {
      error = err
    }
    assertStringIncludes(String(error), "content/blog/bad-post.md", md)
    assertStringIncludes(String(error), reason, md)
  }
})

Deno.test("toDevToMarkdown swaps each tag for its fallback and a link to its anchor", () => {
  const url =
    "https://antonshubin.com/blog/p?utm_source=devto&utm_medium=social&utm_campaign=p"
  const body = [
    "Intro.",
    "",
    "<Gauge level={10} />",
    "Next paragraph.",
    "",
    "```tsx",
    "<Gauge level={10} />",
    "```",
    "",
  ].join("\n")
  assertEquals(
    toDevToMarkdown(body, url, FIXTURES),
    [
      "Intro.",
      "",
      `| Level |\n| --- |\n| 10 | <!-- ${url} -->`,
      "",
      `Try it on antonshubin.com: <${url}#gauge-10>`,
      "",
      "Next paragraph.",
      "",
      "```tsx",
      "<Gauge level={10} />",
      "```",
      "",
    ].join("\n"),
  )
})

/** Posts that embed a component, and the tags each one uses. */
const POSTS_WITH_COMPONENTS: Record<string, string[]> = {
  "opus-5-5-vs-sonnet-5-agent-costs": ["CachedShareSlider"],
  "cost-optimization-laboratory": ["FrameworkChecklist"],
  "do-you-need-a-developer-ai-app": ["DeveloperNeedQuiz"],
  "hire-developer-take-over-ai-built-app": ["ProposalChecklist"],
  "how-much-does-a-saas-mvp-cost": ["MvpCostCalculator"],
  "migrate-from-deno-to-node-and-bun": ["DenoTiesChecklist"],
  "trail-code-claude-code-test": [
    "TaskCostChart",
    "TaskCostChart",
    "RunsCalculator",
  ],
  "saas-boilerplate-for-your-mvp": ["SaasPlumbingChecklist"],
  "is-my-ai-built-app-safe-to-launch": ["LaunchCheck"],
  "neon-hydrogen-carbon-fable-agent-costs": ["StepVsRateExplorer"],
  "claude-code-vs-antigravity-vs-codex": ["SubscriptionTaskCalculator"],
  "claude-codex-antigravity-200-plans": ["PlanWeekCalculator"],
  "meeting-duration-across-daylight-saving-time": ["MeetingTimeline"],
}

Deno.test("toDevToMarkdown preserves posts without components or a recording byte for byte", async () => {
  let checked = 0
  for await (const file of Deno.readDir("content/blog")) {
    if (!file.name.endsWith(".md")) continue
    const slug = file.name.slice(0, -3)
    if (Object.hasOwn(POSTS_WITH_COMPONENTS, slug)) continue
    const body = postBody(await Deno.readTextFile(`content/blog/${file.name}`))
    const url = `https://antonshubin.com/blog/${slug}`
    if (slug === "motorcycle-squeak-ai") {
      assert(
        toDevToMarkdown(body, url).includes(
          `[Watch with captions](${url}#recording)`,
        ),
      )
      continue
    }
    assertEquals(toDevToMarkdown(body, url), body, file.name)
    checked++
  }
  assert(checked > 10, `only ${checked} posts checked`)
})

Deno.test("each post with components embeds exactly the components listed for it", async () => {
  for await (const file of Deno.readDir("content/blog")) {
    if (!file.name.endsWith(".md")) continue
    const slug = file.name.slice(0, -3)
    const body = postBody(await Deno.readTextFile(`content/blog/${file.name}`))
    const { segments } = await renderBlogPost(body, { slug })
    assertEquals(
      segments.flatMap((s) => s.kind === "component" ? [s.tag] : []),
      POSTS_WITH_COMPONENTS[slug] ?? [],
      slug,
    )
  }
})

Deno.test("the Dev.to body of each post with components has its fallback and a Try it link instead of every tag", async () => {
  const expected: Record<string, string[]> = {
    "opus-5-5-vs-sonnet-5-agent-costs": [
      "| 75% | 1.25× |",
      "#per-call-price>",
    ],
    "cost-optimization-laboratory": [
      "as a checklist you can tick",
      "#decision-framework>",
    ],
    "do-you-need-a-developer-ai-app": [
      "| Does it take payments? | What depends on your app |",
      '| A "yes" in the first group, two or more in the second | You need someone on it ongoing |',
      "#developer-need-quiz>",
    ],
    "hire-developer-take-over-ai-built-app": [
      "as a checklist you can tick for a proposal you received",
      "#proposal-checklist>",
    ],
    "how-much-does-a-saas-mvp-cost": [
      "| Phone apps for iOS and Android | 10–20 days |",
      "#mvp-cost>",
    ],
    "migrate-from-deno-to-node-and-bun": [
      "works as a checklist you can tick for your own project",
      "#deno-ties>",
    ],
    "trail-code-claude-code-test": [
      "| Cache static assets | $1.92 | $2.42 | +26% | 0 |",
      "#cost-pull>",
      "| Connection pooling | $3.63 | $2.64 | −27.3% | 0 |",
      "#cost-push>",
      "| 12% | 48 | 14 | 5 | 3 |",
      "#how-many-tasks>",
    ],
    "neon-hydrogen-carbon-fable-agent-costs": [
      "| Fable 5.2 | $0.090 | 13.9 | 33% | $1.88 |",
      "#step-vs-rate>",
    ],
    "claude-code-vs-antigravity-vs-codex": [
      "| Hydrogen (medium), Antigravity (projected) | 13,633 | $0.015 |",
      "#tasks-per-200>",
    ],
    "claude-codex-antigravity-200-plans": [
      "| Google AI Ultra 20x, in Antigravity | at least $2,236 | at most 105% |",
      "#price-your-week>",
    ],
    "meeting-duration-across-daylight-saving-time": [
      "| Start | 01:30 UTC+01:00 | 00:30 |",
      "| 30 min | 03:00 UTC+02:00 | 01:00 |",
      "| 60 min | 03:30 UTC+02:00 | 01:30 |",
      "| Start | First 02:00 UTC+02:00 | 00:00 |",
      "| 60 min | Second 02:00 UTC+01:00 | 01:00 |",
      "| 90 min | Second 02:30 UTC+01:00 | 01:30 |",
      "#meeting-timeline>",
    ],
  }
  for (const [slug, parts] of Object.entries(expected)) {
    const body = postBody(await Deno.readTextFile(`content/blog/${slug}.md`))
    const md = toDevToMarkdown(body, `https://antonshubin.com/blog/${slug}`)
    for (const part of parts) assertStringIncludes(md, part, slug)
    const tags = POSTS_WITH_COMPONENTS[slug]
    for (const tag of tags) {
      assert(!md.includes(`<${tag}`), `${slug} still has <${tag}`)
    }
    assertEquals(
      md.split("Try it on antonshubin.com: ").length - 1,
      tags.length,
      slug,
    )
  }
})

Deno.test("toDevToMarkdown fails on a component tag inside a raw HTML block", () => {
  assertThrows(
    () =>
      toDevToMarkdown(
        "<details>\n<summary>x</summary>\n<Gauge level={1} />\n</details>\n",
        "https://antonshubin.com/blog/x",
        FIXTURES,
      ),
    Error,
    "content/blog/x.md: <Gauge>: a component must sit at the top level",
  )
})

Deno.test("a commented-out or code-block tag is no component and no error", async () => {
  for (
    const md of [
      "<!--\n<Gauge level={1} />\n-->\n",
      "<div>\n<!--\n<Gauge level={1} />\n    <Gauge level={2} />\n-->\n</div>\n",
      "Text.\n\n    <Gauge level={1} />\n",
    ]
  ) {
    const { segments } = await renderBlogPost(md, { components: FIXTURES })
    assertEquals(segments.map((s) => s.kind), ["html"], md)
    assertEquals(
      toDevToMarkdown(md, "https://antonshubin.com/blog/x", FIXTURES),
      md,
    )
  }
})

Deno.test("a tag a raw HTML block would send to the page raw fails, naming its element", async () => {
  const cases: [string, string][] = [
    ["<div>\n    <Gauge level={1} />\n</div>\n", "div"],
    ["<div>\n        <Gauge level={1} />\n</div>\n", "div"],
    ["<div>\n\t<Gauge level={1} />\n</div>\n", "div"],
    // The comment's own tag and element do not count.
    [
      "<div>\n<!--\n<Gauge level={1} />\n<span>\n-->\n<section>\n<Gauge level={2} />\n</section>\n</div>\n",
      "section",
    ],
    ["<!--\n--> <Gauge level={1} />\n", "html"],
    // Unclosed, the comment swallows the rest of the post.
    ["<!--\n<Gauge level={1} />\n", "html"],
  ]
  for (const [md, element] of cases) {
    const reason = `content/blog/x.md: <Gauge>: a component must sit at the ` +
      `top level of the post, not inside the raw HTML element <${element}>`
    await assertRejects(
      async () => await renderBlogPost(md, { slug: "x", components: FIXTURES }),
      Error,
      reason,
      md,
    )
    assertThrows(
      () => toDevToMarkdown(md, "https://antonshubin.com/blog/x", FIXTURES),
      Error,
      reason,
      md,
    )
  }
})

Deno.test("toDevToMarkdown names the post from its URL when a tag is bad", () => {
  assertThrows(
    () =>
      toDevToMarkdown(
        "<Gauge />\n",
        "https://antonshubin.com/blog/x?a=1",
        FIXTURES,
      ),
    Error,
    "content/blog/x.md: <Gauge>",
  )
})

Deno.test("every post in content/blog renders, with each component tag registered and valid", async () => {
  let posts = 0
  for await (const file of Deno.readDir("content/blog")) {
    if (!file.name.endsWith(".md")) continue
    const slug = file.name.slice(0, -3)
    const body = postBody(await Deno.readTextFile(`content/blog/${file.name}`))
    const { segments } = await renderBlogPost(body, { slug })
    assert(segments.length > 0, `${slug} renders no body`)
    posts++
  }
  assert(posts > 10, `only ${posts} posts found in content/blog`)
})

Deno.test("a paragraph that opens with a tag in inline code or prose stays a paragraph", async () => {
  const md = "Intro.\n\n`<Gauge />` is the gauge.\n\nA <Foo> tag.\n"
  const { segments } = await renderBlogPost(md, {
    slug: "p",
    components: FIXTURES,
  })
  assertEquals(segments.map((s) => s.kind), ["html"])
  const [only] = segments
  assert(only.kind === "html")
  assertStringIncludes(
    only.html,
    "<p><code>&lt;Gauge /&gt;</code> is the gauge.</p>",
  )
  assertStringIncludes(only.html, "<p>A <Foo> tag.</p>")
  assertEquals(toDevToMarkdown(md, "https://example.com/blog/p", FIXTURES), md)
})

Deno.test("the step-vs-rate explorer renders Carbon's result and a table of all six models before it hydrates", () => {
  const html = render(h(StepVsRateExplorer, { post: "p" }))
  assertStringIncludes(
    html,
    "At these settings a passed task costs $5.21, the same as Carbon's measured bill.",
  )
  // The arms table is the one with a caption; the chart's table has none.
  const table = html.match(/<table[^>]*><caption[\s\S]*?<\/table>/)?.[0]
  assert(table, "no captioned table of the six models")
  const rows = [...table.matchAll(/<th scope="row"[^>]*>([^<]+)<\/th>/g)]
    .map((m) => m[1])
  assertEquals(rows, AGENT_ARMS.map((a) => a.label))
  assertStringIncludes(table, ">$5.21</td>")
  // Nothing is changed yet, so Reset holds its place but cannot be reached.
  const reset = html.match(
    /<button[^>]*class="([^"]*)"[^>]*>Reset to measured values<\/button>/,
  )
  assert(reset, "no reset button")
  assert(reset[1].split(" ").includes("invisible"), reset[1])
})
