// #765: the site sets type in Geist since #656, and a blog chart that still
// names IBM Plex draws in whatever font the reader's machine falls back to.
// #951: the site serves blog SVGs from its own origin, so one opened at its
// address could run script or load another file.
import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import { unsafeSvgRule } from "@spy4x/platform/universal/svg-safety"

const root = new URL("../", import.meta.url)

/** Every .svg under `dir`, as root-relative paths. */
async function svgs(dir: string): Promise<string[]> {
  const found: string[] = []
  for await (const entry of Deno.readDir(new URL(`${dir}/`, root))) {
    const path = `${dir}/${entry.name}`
    if (entry.isDirectory) found.push(...await svgs(path))
    else if (entry.name.endsWith(".svg")) found.push(path)
  }
  return found
}

Deno.test("no blog SVG names IBM Plex", async () => {
  const files = await svgs("static/img/blog")
  // The walk reached the charts, so an empty result cannot pass silently.
  assert(files.length >= 6, `found only ${files.length} SVGs`)
  const plex: string[] = []
  for (const file of files) {
    if (/Plex/i.test(await Deno.readTextFile(new URL(file, root)))) {
      plex.push(file)
    }
  }
  assertEquals(plex, [])
})

Deno.test("no served blog SVG holds script or an outside reference", async () => {
  const files = await svgs("static/img/blog")
  assert(files.length >= 6, `found only ${files.length} SVGs`)
  const breaches: { file: string; rule: string }[] = []
  for (const file of files) {
    const rule = unsafeSvgRule(await Deno.readTextFile(new URL(file, root)))
    if (rule) breaches.push({ file, rule })
  }
  assertEquals(breaches, [])
})
