// Guard for #657: page and section containers use two widths, reading
// (`max-w-2xl`) and wide (`max-w-6xl`), so the text edge stays put from page
// to page. A `max-w-3xl`, `4xl` or `5xl` coming back is a third width.
import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"

const ROOT = new URL("../", import.meta.url)
const DIRS = ["routes", "components", "islands"]
/**
 * The three retired widths as a whole class: with any variant (`lg:`), either
 * important mark (`!max-w-4xl`, `max-w-3xl!`), and inside `(...)` or a string.
 */
const RETIRED = /(?<![\w-])!?max-w-[345]xl!?(?![\w-])/g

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

Deno.test("no route, component or island uses max-w-3xl, max-w-4xl or max-w-5xl (#657)", async () => {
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
      for (const match of line.matchAll(RETIRED)) {
        hits.push(
          `${file.pathname.slice(ROOT.pathname.length)}:${i + 1}: ${match[0]}`,
        )
      }
    })
  }
  assertEquals(
    hits,
    [],
    `use max-w-2xl for running prose, max-w-6xl for grids, tables and maps:\n${
      hits.join("\n")
    }`,
  )
})
