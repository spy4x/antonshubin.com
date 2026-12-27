import { assertEquals, assertNotEquals } from "jsr:@std/assert@^1.0.0"
import { imageVersionMap } from "./image-version-map.ts"

Deno.test("a picture's version follows its bytes, not the build or its neighbours", async () => {
  const dir = await Deno.makeTempDir()
  try {
    await Deno.mkdir(`${dir}/projects`)
    await Deno.writeTextFile(`${dir}/projects/a b.webp`, "one")
    await Deno.writeTextFile(`${dir}/logo.svg`, "logo")
    const before = await imageVersionMap(dir, "/img")
    assertEquals(Object.keys(before).sort(), [
      "/img/logo.svg",
      "/img/projects/a b.webp",
    ])
    assertEquals(await imageVersionMap(dir, "/img"), before)

    await Deno.writeTextFile(`${dir}/projects/a b.webp`, "two")
    const after = await imageVersionMap(dir, "/img")
    assertNotEquals(
      after["/img/projects/a b.webp"],
      before["/img/projects/a b.webp"],
    )
    assertEquals(after["/img/logo.svg"], before["/img/logo.svg"])
  } finally {
    await Deno.remove(dir, { recursive: true })
  }
})
