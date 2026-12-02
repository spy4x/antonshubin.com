import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"

const read = (path: string) =>
  Deno.readTextFile(new URL(`../${path}`, import.meta.url))

Deno.test("every deno.json task is in the AGENTS.md task list", async () => {
  const { tasks } = JSON.parse(await read("deno.json"))
  const agents = await read("AGENTS.md")
  const missing = Object.keys(tasks).filter((name) =>
    !new RegExp(
      `^deno task ${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s`,
      "m",
    )
      .test(agents)
  )
  assert(Object.keys(tasks).length > 10, "deno.json has no task list")
  assertEquals(missing, [], "add these tasks to AGENTS.md's Tasks block")
})

Deno.test("every deno install in the Dockerfile is frozen", async () => {
  const installs = (await read("Dockerfile")).split("\n")
    .filter((line) => /\bdeno install\b/.test(line))
  assert(installs.length > 0, "the Dockerfile installs nothing")
  assertEquals(installs.filter((line) => !line.includes("--frozen")), [])
})
