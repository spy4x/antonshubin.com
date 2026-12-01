import { assertEquals } from "jsr:@std/assert@^1.0.0"
import { walk } from "jsr:@std/fs@^1.0.0/walk"

Deno.test("no test changes the working directory, which parallel test files share", async () => {
  const offenders: string[] = []
  for (
    const dir of ["components", "islands", "lib", "routes", "scripts", "test"]
  ) {
    for await (const entry of walk(dir, { exts: [".ts", ".tsx"] })) {
      if (!/\.test\.tsx?$/.test(entry.name)) continue
      const text = await Deno.readTextFile(entry.path)
      if (/Deno\.chdir\(/.test(text.replace(/\/\/.*$/gm, ""))) {
        offenders.push(entry.path)
      }
    }
  }
  assertEquals(offenders, [])
})
