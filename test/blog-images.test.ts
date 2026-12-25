// Guard: every file under static/img/blog/ is used. Rewrites of posts dropped
// memes and covers but left their files behind (#651, #453), and each one
// ships in the repository and the Docker image for nothing. A file counts as
// used when its site path appears in the source, the posts or the docs (tests
// excluded, so a test cannot keep a dead image alive), or when it is one of
// the copies `coverWebp()` and `coverMail()` derive from a post's `coverImage`.
// Fix a
// failure by deleting the file, or by referencing it.
import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import { imageSize } from "@spy4x/platform/universal/image-size"
import { coverMail, coverWebp, loadBlogArticles } from "../lib/blog-posts.ts"

const root = new URL("../", import.meta.url)

/** Widest `cover-full.webp`: `scripts/blog-cover.sh` resizes with `720x>` (#662). */
const COVER_MAX_WIDTH = 720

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

/** Site paths found by convention: the copies of each post's cover. */
function conventionPaths(): Set<string> {
  const derived = new Set<string>()
  const posts = loadBlogArticles(new URL("content/blog", root).pathname)
  assert(posts.length > 10, `found only ${posts.length} posts`)
  for (const post of posts) {
    for (const path of Object.values(coverWebp(post.coverImage))) {
      derived.add(path)
    }
    derived.add(coverMail(post.coverImage))
  }
  return derived
}

/** Site paths under `/img/` that `text` names, such as a post's images. */
function imagePaths(text: string): string[] {
  return text.match(/(?<![\w.-])\/img\/[^\s"'`()<>\[\]]+/g) ?? []
}

Deno.test("an image path is read from Markdown, HTML and front matter", () => {
  assertEquals(
    imagePaths(
      `![A](/img/blog/a/one.webp) <img src="/img/tools/b.webp">\n` +
        `coverImage: "/img/blog/a/cover.png"`,
    ),
    ["/img/blog/a/one.webp", "/img/tools/b.webp", "/img/blog/a/cover.png"],
  )
})

Deno.test("every image a post names is a file under static/img", async () => {
  const missing: string[] = []
  let named = 0
  for (const file of await files("content/blog")) {
    if (!file.endsWith(".md")) continue
    const text = await Deno.readTextFile(new URL(file, root))
    for (const path of imagePaths(text)) {
      named++
      try {
        if (!(await Deno.stat(new URL(`static${path}`, root))).isFile) {
          missing.push(`${file}: ${path}`)
        }
      } catch (err) {
        if (!(err instanceof Deno.errors.NotFound)) throw err
        missing.push(`${file}: ${path}`)
      }
    }
  }
  assert(named > 100, `posts name only ${named} images`)
  assertEquals(missing, [], "add these files or fix the paths")
})

Deno.test("every file under static/img/blog is referenced", async () => {
  const images = await files("static/img/blog")
  assert(images.length > 100, `found only ${images.length} blog images`)
  const used = new Set([...await namedPaths(), ...conventionPaths()])
  const paths = images.map((file) => file.slice("static".length))
  const unused = paths.filter((path) => !used.has(path)).sort()
  assertEquals(unused, [], "delete these files or reference them")
})

// The front matter `coverSize` becomes the cover <img>'s width and height: a
// wrong one makes the page jump while it loads, and a wider cover makes every
// post page heavier.
Deno.test("every post's coverSize is the size of its cover-full.webp", async () => {
  const posts = loadBlogArticles(new URL("content/blog", root).pathname)
  assert(posts.length > 10, `found only ${posts.length} posts`)
  const problems: string[] = []
  for (const post of posts) {
    const path = `static${coverWebp(post.coverImage).whole}`
    const head = (await Deno.readFile(new URL(path, root))).subarray(0, 30)
    const size = imageSize(head)
    if (!size) {
      problems.push(`${post.slug}: cannot read the size of ${path}`)
      continue
    }
    const actual = `${size.width}x${size.height}`
    const declared = `${post.coverSize.width}x${post.coverSize.height}`
    if (actual !== declared) {
      problems.push(
        `${post.slug}: coverSize is ${declared} but cover-full.webp is ${actual}`,
      )
    }
    if (size.width > COVER_MAX_WIDTH) {
      problems.push(
        `${post.slug}: cover-full.webp is ${size.width}px wide, over the ${COVER_MAX_WIDTH}px cap`,
      )
    }
  }
  assertEquals(
    problems,
    [],
    "copy the coverSize line scripts/blog-cover.sh prints, or resize the cover",
  )
})
