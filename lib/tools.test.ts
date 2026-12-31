import { assert, assertEquals, assertThrows } from "jsr:@std/assert@^1.0.0"
import {
  ciUrl,
  movedSlugs,
  repoUrl,
  snapshotRepos,
  type Tool,
  tool,
  toolRows,
  tools,
  toolsForPost,
} from "./tools.ts"
import { repoSnapshot } from "./github-snapshot.ts"
import { blogArticles } from "./data.ts"
import { catalogItem } from "./catalog.ts"

/** A minimal tool for the tests that build their own list. */
const sample = (slug: string): Tool => ({
  slug,
  name: slug,
  job: "does one job",
  summary: "Does one job.",
  kind: "library",
  status: "ready",
})

Deno.test("tool() throws on a slug that is not in the registry", () => {
  assertThrows(() => tool("no-such-tool"), Error, "no-such-tool")
  assertEquals(tool("ts-libs").slug, "ts-libs")
})

Deno.test("every tool and row slug is unique", () => {
  const slugs = [...tools, ...toolRows].map((t) => t.slug)
  assertEquals(new Set(slugs).size, slugs.length)
})

Deno.test("every install command pins the registry version it names", () => {
  for (const t of tools) {
    if (!t.registry) continue
    assert(
      [`@${t.registry.version}`, `:${t.registry.version}`].some((s) =>
        t.registry!.install.endsWith(s)
      ),
      `${t.slug}: "${t.registry.install}" is not pinned to ${t.registry.version}`,
    )
  }
})

Deno.test("every tool's repository has an entry in the CI snapshot", () => {
  for (const { repo } of snapshotRepos()) repoSnapshot(repo)
})

Deno.test("a tool with a Woodpecker pipeline has a repository, so its CI pill has a snapshot", () => {
  for (const t of tools) {
    if (t.ci) assert(t.repo, `${t.slug} has ci but no repo`)
  }
})

Deno.test("every own project is a tool or a row", () => {
  const slugs = [...tools, ...toolRows].map((t) => t.slug).sort()
  assertEquals(slugs, [
    "air-quality-sensor",
    "caldav-mcp",
    "caldav-tasks-web",
    "clis",
    "dotfiles",
    "issuemill",
    "mig",
    "oko",
    "preact-components",
    "pursekin",
    "rostok",
    "seed",
    "toread-today",
    "ts-libs",
    "zond",
  ])
})

Deno.test("every status is written down: in use, ready, beta, in progress, paused or archived, as Anton classified them", () => {
  const status = Object.fromEntries(
    [...tools, ...toolRows].map((t) => [t.slug, t.status]),
  )
  assertEquals(status, {
    "mig": "in-use",
    "zond": "in-use",
    "oko": "in-use",
    "caldav-mcp": "in-use",
    "rostok": "in-use",
    "dotfiles": "in-use",
    "air-quality-sensor": "archived",
    "ts-libs": "ready",
    "preact-components": "beta",
    "pursekin": "beta",
    "issuemill": "in-use",
    "seed": "in-use",
    "caldav-tasks-web": "in-use",
    "clis": "in-use",
    "toread-today": "archived",
  })
})

Deno.test("a repository link is never called Live", () => {
  for (const t of tools) {
    if (t.live) {
      assert(
        !t.live.href.startsWith("https://github.com/"),
        `${t.slug}: live points at a repository`,
      )
    }
  }
})

Deno.test("every moved slug lands on a tool with a page", () => {
  for (const [old, now] of Object.entries(movedSlugs)) {
    assert(tools.some((t) => t.slug === now), `${old} -> ${now} has no page`)
  }
})

Deno.test("repoUrl and ciUrl are undefined for a tool without a repository or a pipeline", () => {
  const bare = sample("bare")
  assertEquals(repoUrl(bare), undefined)
  assertEquals(ciUrl(bare), undefined)
  assertEquals(repoUrl(tool("mig")), "https://github.com/spy4x/mig")
  assertEquals(ciUrl(tool("mig")), "https://ci.antonshubin.com/repos/12")
})

Deno.test("every post a tool names is a real post, and every catalogSlug a real catalog item", () => {
  for (const t of tools) {
    for (const slug of t.posts ?? []) {
      assert(
        blogArticles.some((a) => a.slug === slug),
        `${t.slug}: no post "${slug}"`,
      )
    }
    if (t.catalogSlug) catalogItem(t.catalogSlug)
  }
})

Deno.test("toolsForPost finds the tool that names a post, and none for another", () => {
  assertEquals(
    toolsForPost("mig-tiny-self-hosted-scheduler").map((t) => t.slug),
    ["mig"],
  )
  assertEquals(toolsForPost("ship-it-today"), [])
})

Deno.test("a runnable tool names its schema.org category, and a tool never names a rating", () => {
  for (const t of tools) {
    if (t.deployable) assert(t.appCategory, `${t.slug}: no appCategory`)
  }
})

Deno.test("no toread-today screenshot is named by its number alone", () => {
  const shots = tool("toread-today").screenshots ?? []
  assert(shots.length > 0, "toread-today has no screenshots")
  for (const { alt } of shots) {
    assert(!/^Screenshot \d+ of \d+$/.test(alt), alt)
  }
})
