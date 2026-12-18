// Guard for #785: the bundled Geist and Literata files stop at weight 600, so a
// `font-bold` (700) or heavier class makes the browser fake the bold. And the
// installed app's chrome uses the page background, `#15120f`, like the
// `theme-color` meta in `routes/_app.tsx`.
import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"

const ROOT = new URL("../", import.meta.url)
const DIRS = ["routes", "components", "islands"]
/** A weight above 600 as a whole class, with any variant or important mark. */
const TOO_HEAVY = /(?<![\w-])!?font-(bold|extrabold|black)!?(?![\w-])/g

async function sourceFiles(dir: URL): Promise<URL[]> {
  const files: URL[] = []
  for await (const entry of Deno.readDir(dir)) {
    const url = new URL(entry.name + (entry.isDirectory ? "/" : ""), dir)
    if (entry.isDirectory) files.push(...await sourceFiles(url))
    else if (/\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) {
      files.push(url)
    }
  }
  return files
}

Deno.test("no route, component or island asks for a weight above 600 (#785)", async () => {
  const files = (await Promise.all(
    DIRS.map((dir) => sourceFiles(new URL(`${dir}/`, ROOT))),
  )).flat()
  assert(
    files.length > 50,
    `expected to scan the site's sources, found ${files.length} files`,
  )
  const hits: string[] = []
  for (const file of files) {
    const lines = (await Deno.readTextFile(file)).split("\n")
    lines.forEach((line, i) => {
      for (const match of line.matchAll(TOO_HEAVY)) {
        hits.push(
          `${file.pathname.slice(ROOT.pathname.length)}:${i + 1}: ${match[0]}`,
        )
      }
    })
  }
  assertEquals(
    hits,
    [],
    `the fonts stop at 600, use font-semibold:\n${hits.join("\n")}`,
  )
})

Deno.test("manifest.json colors match the page background (#785)", async () => {
  const manifest = JSON.parse(
    await Deno.readTextFile(new URL("static/manifest.json", ROOT)),
  )
  const app = await Deno.readTextFile(new URL("routes/_app.tsx", ROOT))
  const meta = app.match(/<meta name="theme-color" content="(#[0-9a-f]{6})"/)
  assertEquals(meta?.[1], "#15120f")
  assertEquals(
    [manifest.background_color, manifest.theme_color],
    ["#15120f", "#15120f"],
  )
})
