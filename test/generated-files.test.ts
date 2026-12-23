// Guards `.ringmaster/generated.json`, the files a merge may rebuild instead of
// merging by hand (docs/images.md, "OG link-preview images"). A path that
// moved, or an output the list misses, would only show at the next conflict.
import { assert } from "jsr:@std/assert@^1.0.0"

const ROOT = new URL("../", import.meta.url)
const LIST = ".ringmaster/generated.json"
const HASHES = "scripts/og-hashes.json"
const OG_DIR = "static/img/og/"

const readJson = async (path: string) =>
  JSON.parse(await Deno.readTextFile(new URL(path, ROOT)))

const { files }: { files: string[] } = await readJson(LIST)

async function exists(entry: string): Promise<boolean> {
  const url = new URL(entry, ROOT)
  try {
    if (!entry.endsWith("/")) return (await Deno.stat(url)).isFile
    for await (const _ of Deno.readDir(url)) return true
    return false
  } catch (error) {
    if (
      error instanceof Deno.errors.NotFound ||
      error instanceof Deno.errors.NotADirectory
    ) return false
    throw error
  }
}

Deno.test("every path a merge may rebuild exists", async () => {
  for (const entry of files) {
    assert(
      await exists(entry),
      `Every entry in ${LIST} must be a file, or a non-empty folder ending in "/", but "${entry}" is not: update the entry to where those files are now, or remove it.`,
    )
  }
})

Deno.test("every file deno task og writes may be rebuilt by a merge", async () => {
  // The hashes file records one key per card, a path under the OG folder.
  const cards = Object.keys(await readJson(HASHES))
  assert(cards.length > 0, `${HASHES} names no cards`)
  const written = [
    HASHES,
    ...cards.map((card) =>
      new URL(card, new URL(OG_DIR, ROOT)).href.slice(ROOT.href.length)
    ),
  ]
  for (const file of written) {
    assert(
      files.some((entry) =>
        entry.endsWith("/") ? file.startsWith(entry) : file === entry
      ),
      `Every file \`deno task og\` writes must be listed in ${LIST}, but "${file}" is not: add it or its folder to "files".`,
    )
  }
})
