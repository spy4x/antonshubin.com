import { assertEquals } from "jsr:@std/assert@^1.0.0"

// The real live.ts in a child process, with a fake runner beside a copy of it.
const REPO = new URL(`../../`, import.meta.url).pathname

const FAKE_RUNNER = `
if (Deno.env.get("LIGHTHOUSE_PROFILE") === "mobile") {
  console.log("Below the Lighthouse budget twice:\\nfirst: /about performance 0.9")
  Deno.exit(1)
}
console.log("desktop started")
setTimeout(() => Deno.exit(9), 60_000)
`

Deno.test(`a check stopped in desktop still pushes the mobile miss, once`, async () => {
  const root = await Deno.makeTempDir()
  const pushes: { title: string | null; body: string }[] = []
  const server = Deno.serve(
    { hostname: `127.0.0.1`, port: 0, onListen: () => {} },
    async (request) => {
      pushes.push({
        title: request.headers.get(`Title`),
        body: await request.text(),
      })
      return new Response(`{}`)
    },
  )
  let child: Deno.ChildProcess | undefined
  let deadline: number | undefined
  try {
    await Deno.mkdir(`${root}/scripts/lighthouse`, { recursive: true })
    for (
      const file of [
        `scripts/lighthouse/live.ts`,
        `scripts/weekly-numbers.ts`,
        `scripts/cloudflare-purge.ts`,
      ]
    ) {
      await Deno.copyFile(`${REPO}${file}`, `${root}/${file}`)
    }
    // live.ts hands the runner a lock beside it, once it has one.
    await Deno.copyFile(
      `${REPO}scripts/lighthouse/deno.lock`,
      `${root}/scripts/lighthouse/deno.lock`,
    ).catch(() => {})
    await Deno.writeTextFile(
      `${root}/scripts/lighthouse/runner.ts`,
      FAKE_RUNNER,
    )
    child = new Deno.Command(Deno.execPath(), {
      args: [
        `run`,
        `--allow-all`,
        `--config`,
        `${REPO}deno.json`,
        `--frozen`,
        `${root}/scripts/lighthouse/live.ts`,
        `http://127.0.0.1:1`,
      ],
      env: {
        CHROME_PATH: `/no/chrome`,
        NTFY_URL: `http://127.0.0.1:${server.addr.port}`,
        NTFY_TOPIC: `topic`,
        NTFY_TOKEN: `placeholder`,
      },
      stdout: `piped`,
      stderr: `piped`,
    }).spawn()
    const spawned = child
    deadline = setTimeout(() => spawned.kill(`SIGKILL`), 60_000)
    const errors = new Response(child.stderr).text()
    let output = ``
    let stopped = false
    for await (
      const text of child.stdout.pipeThrough(new TextDecoderStream())
    ) {
      output += text
      if (!stopped && output.includes(`desktop started`)) {
        stopped = true
        child.kill(`SIGTERM`)
      }
    }
    const { code } = await child.status
    assertEquals(code, 143, `${output}\n${await errors}`)
    assertEquals(pushes.length, 1)
    assertEquals(
      pushes[0].title,
      `antonshubin.com: live Lighthouse could not measure, stopped`,
    )
    assertEquals(
      pushes[0].body,
      `stopped by SIGTERM (a new deploy or the 45-minute deadline)\n\n` +
        `mobile (exit 1):\nBelow the Lighthouse budget twice:\n` +
        `first: /about performance 0.9\n`,
    )
  } finally {
    clearTimeout(deadline)
    try {
      child?.kill(`SIGKILL`)
    } catch { /* it already exited */ }
    await server.shutdown()
    await Deno.remove(root, { recursive: true })
  }
})
