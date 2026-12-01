// Guard: every file under static/img/blog/ is used. Rewrites of posts dropped
// memes and covers but left their files behind (#651, #453), and each one
// ships in the repository and the Docker image for nothing. A file counts as
// used when its site path appears in the source, the posts or the docs (tests
// excluded, so a test cannot keep a dead image alive), or when it is one of
// the WebP copies `coverWebp()` derives from a post's `coverImage`. Fix a
// failure by deleting the file, or by referencing it.
import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import { coverWebp, loadBlogArticles } from "../lib/blog-posts.ts"

const root = new URL("../", import.meta.url)

/** Directories whose text may name a blog image. */
const SOURCES = [
  "content",
  "lib",
  "components",
  "routes",
  "islands",
  "scripts",
  "docs",
  "assets",
]
/**
 * Unreferenced files kept on purpose, each with its reason. Delete an entry
 * together with its file.
 */
const KEEP: Record<string, string> = {
  "/img/blog/opus-5-5-vs-sonnet-5-agent-costs/cover.svg":
    "PR #767 edits it; delete it once that PR has merged",
  "/img/blog/opus-5-5-vs-sonnet-5-agent-costs/per-call-price.svg":
    "PR #767 edits it; delete it once that PR has merged",
}
const TEXT = /\.(ts|tsx|md|json|css|sh|html|ya?ml)$/
const SITE_PATH = /\/img\/blog\/[^\s"'`()<>\[\]]+/g

/** Every file under `dir`, recursively, as root-relative paths. */
async function files(dir: string): Promise<string[]> {
  const found: string[] = []
  for await (const entry of Deno.readDir(new URL(`${dir}/`, root))) {
    const path = `${dir}/${entry.name}`
    if (entry.isDirectory) found.push(...await files(path))
    else if (entry.isFile) found.push(path)
  }
  return found
}

/** Site paths (`/img/blog/...`) that the source, posts or docs name. */
async function namedPaths(): Promise<Set<string>> {
  const named = new Set<string>()
  for (const dir of SOURCES) {
    for (const file of await files(dir)) {
      if (!TEXT.test(file) || file.endsWith(".test.ts")) continue
      const text = await Deno.readTextFile(new URL(file, root))
      for (const [path] of text.matchAll(SITE_PATH)) named.add(path)
    }
  }
  return named
}

/** Site paths found by convention: the WebP copies of each post's cover. */
function conventionPaths(): Set<string> {
  const derived = new Set<string>()
  const posts = loadBlogArticles(new URL("content/blog", root).pathname)
  assert(posts.length > 10, `found only ${posts.length} posts`)
  for (const post of posts) {
    for (const path of Object.values(coverWebp(post.coverImage))) {
      derived.add(path)
    }
  }
  return derived
}

Deno.test("every file under static/img/blog is referenced", async () => {
  const images = await files("static/img/blog")
  assert(images.length > 100, `found only ${images.length} blog images`)
  const used = new Set([...await namedPaths(), ...conventionPaths()])
  const paths = images.map((file) => file.slice("static".length))
  const unused = paths.filter((path) => !used.has(path) && !KEEP[path]).sort()
  assertEquals(unused, [], "delete these files or reference them")
})

Deno.test("every kept blog image still exists and is still unused", async () => {
  const images = new Set(
    (await files("static/img/blog")).map((file) => file.slice("static".length)),
  )
  const used = new Set([...await namedPaths(), ...conventionPaths()])
  const stale = Object.keys(KEEP).filter((p) => !images.has(p) || used.has(p))
  assertEquals(stale, [], "remove these entries from KEEP")
})
