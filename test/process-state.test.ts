// CI runs the unit test files two at a time in one process
// (`deno test --parallel`, DENO_JOBS=2, #725). Each file gets its own
// globals, but the environment and the working directory belong to the
// process, so a file that changes them changes them for the file beside it
// too (#726). A unit test passes env to a spawned server through
// `startSite({ env })` and hands config to the function under test instead.
// The browser tests are left out: `scripts/browser-shard.ts` runs them in
// their own process, one file after another.
import { assertEquals } from "jsr:@std/assert@^1.0.0"
import { fromFileUrl, join, relative } from "@std/path"

const ROOT = fromFileUrl(new URL("../", import.meta.url))
const SKIP_DIRS = new Set([
  "node_modules",
  "_fresh",
  "static",
  "content",
  "seed-site",
])
const MUTATION = /\bDeno\.(?:env\.(?:set|delete)|chdir)\s*\(/

/** The 1-based line numbers of `source` that change the process env or cwd. */
export function processStateLines(source: string): number[] {
  return source.split("\n").flatMap((line, i) =>
    MUTATION.test(line) ? [i + 1] : []
  )
}

/** Every unit test file under `dir`, browser tests and dot folders left out. */
async function unitTestFiles(dir: string): Promise<string[]> {
  const files: string[] = []
  for await (const entry of Deno.readDir(dir)) {
    const path = join(dir, entry.name)
    if (entry.isDirectory) {
      if (!entry.name.startsWith(".") && !SKIP_DIRS.has(entry.name)) {
        files.push(...await unitTestFiles(path))
      }
    } else if (
      /\.test\.tsx?$/.test(entry.name) &&
      !/\.browser\.test\.tsx?$/.test(entry.name)
    ) {
      files.push(path)
    }
  }
  return files
}

Deno.test("the process-state check finds env writes, env deletes and chdir calls", () => {
  // Built from parts, so this file does not trip its own check.
  const d = "Deno."
  const source = [
    `const a = ${d}env.get("A")`,
    `${d}env.set("A", "1")`,
    `${d}env.delete("A")`,
    `${d}chdir("/tmp")`,
    "// `Deno.chdir` named in a comment is fine",
  ].join("\n")
  assertEquals(processStateLines(source), [2, 3, 4])
})

Deno.test("no unit test file changes the process env or working directory, which the file running beside it shares", async () => {
  const files = await unitTestFiles(ROOT)
  if (files.length < 50) {
    throw new Error(`found only ${files.length} unit test files under ${ROOT}`)
  }
  const found = (await Promise.all(
    files.map(async (file) =>
      processStateLines(await Deno.readTextFile(file)).map((line) =>
        `${relative(ROOT, file)}:${line}`
      )
    ),
  )).flat()
  assertEquals(found, [], "pass env through startSite({ env }) or a parameter")
})
