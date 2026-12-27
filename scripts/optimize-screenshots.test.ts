import { assertEquals, assertStringIncludes } from "jsr:@std/assert@^1.0.0"

/**
 * The script finds its images from its own location, so each test runs a copy
 * of it inside a temporary project. The codecs are stubs that reject every
 * image: the real ones come from esm.sh at run time, and a test never depends
 * on the network.
 */

const STUB = `const reject = () => Promise.reject(new Error("not an image"))
export { reject as decode, reject as encode }
export default reject
`

const repo = (path: string) => new URL(`../${path}`, import.meta.url).pathname

async function optimize(
  files: string[],
): Promise<{ code: number; out: string; err: string }> {
  const root = await Deno.makeTempDir({ prefix: "optimize-test-" })
  try {
    for (const dir of ["scripts", "lib", "static/img/tools"]) {
      await Deno.mkdir(`${root}/${dir}`, { recursive: true })
    }
    await Deno.mkdir(`${root}/static/img/projects/x`, { recursive: true })
    for (
      const path of ["scripts/optimize-screenshots.ts", "lib/image-path.ts"]
    ) {
      await Deno.copyFile(repo(path), `${root}/${path}`)
    }
    for (const name of files) {
      await Deno.writeTextFile(
        `${root}/static/img/projects/x/${name}`,
        "not an image",
      )
    }
    const script = await Deno.readTextFile(
      `${root}/scripts/optimize-screenshots.ts`,
    )
    const codecs = script.match(/https:\/\/esm\.sh\/[^"]+/g) ?? []
    await Deno.writeTextFile(`${root}/codec.ts`, STUB)
    await Deno.writeTextFile(
      `${root}/import-map.json`,
      JSON.stringify({
        imports: Object.fromEntries(codecs.map((url) => [url, "./codec.ts"])),
      }),
    )
    const r = await new Deno.Command(Deno.execPath(), {
      args: [
        "run",
        "-A",
        "--config",
        repo("deno.json"),
        "--import-map",
        `${root}/import-map.json`,
        "--frozen",
        `${root}/scripts/optimize-screenshots.ts`,
      ],
    }).output()
    const dec = new TextDecoder()
    return {
      code: r.code,
      out: dec.decode(r.stdout),
      err: dec.decode(r.stderr),
    }
  } finally {
    await Deno.remove(root, { recursive: true })
  }
}

Deno.test("optimize:screenshots tries every PNG, then exits 1 with the number that failed", async () => {
  const r = await optimize(["broken.png", "other.png"])
  assertEquals(r.code, 1, r.err)
  assertStringIncludes(r.err, "broken.png: ")
  assertStringIncludes(r.err, "other.png: ")
  assertStringIncludes(r.out, "Total: ")
  assertStringIncludes(r.err, "2 file(s) failed")
})

Deno.test("optimize:screenshots exits 1 for a broken WebP with no PNG source", async () => {
  const r = await optimize(["broken.webp"])
  assertEquals(r.code, 1, r.err)
  assertStringIncludes(r.err, "broken.webp: ")
  assertStringIncludes(r.err, "1 file(s) failed")
})

Deno.test("optimize:screenshots exits 0 when there is nothing to fail", async () => {
  const r = await optimize([])
  assertEquals(r.code, 0, r.err)
  assertStringIncludes(r.out, "Total: ")
})
