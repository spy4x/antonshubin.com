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

/** The lines of `text` that run `deno install` or `deno i`. */
const installs = (text: string) =>
  text.split("\n").filter((line) => /\bdeno (?:i|install)\b/.test(line))

Deno.test("both install spellings are found, frozen or not", () => {
  assertEquals(
    installs("RUN deno i\nRUN deno install --frozen\nRUN deno info"),
    ["RUN deno i", "RUN deno install --frozen"],
  )
})

Deno.test("every deno install in the Dockerfile is frozen", async () => {
  const lines = installs(await read("Dockerfile"))
  assert(lines.length > 0, "the Dockerfile installs nothing")
  assertEquals(lines.filter((line) => !line.includes("--frozen")), [])
})
