// withSitemapDates: the sitemap dates file exists for the upload and never
// outlives it, after a throw or a signal too.
import { assert, assertEquals, assertRejects } from "jsr:@std/assert@^1.0.0"
import { withSitemapDates } from "./sitemap-dates-file.ts"

const SIGNALS = [["SIGINT", 130], ["SIGTERM", 143], ["SIGHUP", 129]] as const

/** A temp dir and the path of a dates file in it. */
async function withFile(test: (file: string, dir: string) => Promise<void>) {
  const dir = await Deno.makeTempDir()
  try {
    await test(`${dir}/dates.json`, dir)
  } finally {
    await Deno.remove(dir, { recursive: true })
  }
}

async function exists(file: string): Promise<boolean> {
  return await Deno.stat(file).then(() => true, () => false)
}

Deno.test("the file is there during the upload and gone after it", async () => {
  await withFile(async (file) => {
    const result = await withSitemapDates(
      file,
      () => Deno.writeTextFile(file, "{}"),
      async () => {
        assert(await exists(file), "no dates file during the upload")
        return "uploaded"
      },
    )
    assertEquals(result, "uploaded")
    assert(!await exists(file), "the dates file is left")
  })
})

Deno.test("an upload that throws removes the file and passes the error on", async () => {
  await withFile(async (file) => {
    await assertRejects(
      () =>
        withSitemapDates(
          file,
          () => Deno.writeTextFile(file, "{}"),
          () => Promise.reject(new Error("rsync broke")),
        ),
      Error,
      "rsync broke",
    )
    assert(!await exists(file), "the dates file is left")
  })
})

Deno.test("a write that throws still uploads and leaves no file", async () => {
  for (const partial of [true, false]) {
    await withFile(async (file) => {
      let uploaded = false
      await withSitemapDates(
        file,
        async () => {
          if (partial) await Deno.writeTextFile(file, "{")
          throw new Error("no git history")
        },
        () => Promise.resolve(uploaded = true),
      )
      assert(uploaded, "the upload did not run")
      assert(!await exists(file), "the dates file is left")
    })
  }
})

/**
 * Runs withSitemapDates in a child deno, sends it `signal` once it prints
 * "ready" (during the upload, or `after` the whole call) and returns its status.
 */
async function killed(
  signal: Deno.Signal,
  file: string,
  dir: string,
  when: "during" | "after",
): Promise<Deno.CommandStatus> {
  const module = new URL("./sitemap-dates-file.ts", import.meta.url).href
  await Deno.writeTextFile(
    `${dir}/child.ts`,
    `import { withSitemapDates } from ${JSON.stringify(module)}
const [file, when] = Deno.args
const wait = async () => {
  console.log("ready")
  await new Promise((done) => setTimeout(done, 60_000))
}
await withSitemapDates(
  file,
  () => Deno.writeTextFile(file, "{}"),
  when === "during" ? wait : () => Promise.resolve(),
)
await wait()
`,
  )
  const child = new Deno.Command(Deno.execPath(), {
    args: [
      "run",
      // The lockfile: without it Deno refuses a library version under a day old.
      "--frozen",
      `--config=${new URL("../deno.json", import.meta.url).pathname}`,
      "-A",
      `${dir}/child.ts`,
      file,
      when,
    ],
    stdout: "piped",
    signal: AbortSignal.timeout(60_000),
  }).spawn()
  const reader = child.stdout.getReader()
  let out = ""
  while (!out.includes("ready")) {
    const { value, done } = await reader.read()
    assert(!done, `the child ended early: ${out}`)
    out += new TextDecoder().decode(value)
  }
  child.kill(signal)
  await reader.cancel()
  return await child.status
}

Deno.test("a signal during the upload removes the file and exits with its code", async () => {
  for (const [signal, code] of SIGNALS) {
    await withFile(async (file, dir) => {
      const status = await killed(signal, file, dir, "during")
      assert(!await exists(file), `${signal} left the dates file`)
      assertEquals(status.code, code, signal)
    })
  }
})

Deno.test("no signal listener is left after the upload", async () => {
  for (const [signal] of SIGNALS) {
    await withFile(async (file, dir) => {
      const status = await killed(signal, file, dir, "after")
      // A listener still there would exit by itself, with no signal reported.
      assertEquals(status.signal, signal)
    })
  }
})
