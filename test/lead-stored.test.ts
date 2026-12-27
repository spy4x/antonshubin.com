// Rendered-site guard for #1087: a brief is on disk before the relay has
// answered, so stopping the site then loses nothing, and the next start mails
// it with no request asking for it.
import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import { startPermissions, startSite } from "./harness.ts"

/** A relay that accepts each connection and never says anything. */
function silentRelay() {
  const listener = Deno.listen({ hostname: "127.0.0.1", port: 0 })
  const held: Deno.Conn[] = []
  const accepting = (async () => {
    for await (const conn of listener) held.push(conn)
  })().catch(() => {})
  return {
    port: listener.addr.port,
    connections: () => held.length,
    close: async () => {
      listener.close()
      await accepting
      for (const conn of held) conn.close()
    },
  }
}

/** Waits up to 20 s for `done`. */
async function until(done: () => boolean): Promise<void> {
  for (let i = 0; i < 200 && !done(); i++) {
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
}

Deno.test("a brief outlives a stop while the relay is silent, and the next start tries to mail it", async () => {
  const dir = await Deno.makeTempDir()
  const relay = silentRelay()
  const env = {
    LEADS_DIR: dir,
    NTFY_URL: "",
    SMTP_HOST: "127.0.0.1",
    SMTP_PORT: String(relay.port),
    SMTP_USERNAME: "site@example.com",
    SMTP_PASSWORD: "not-a-real-password",
    CONTACT_EMAIL: "owner@example.com",
  }
  try {
    const site = await startSite({ env })
    try {
      const res = await site.get("/api/lead", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-real-ip": "203.0.113.50",
        },
        body: JSON.stringify({
          name: "Jane Doe",
          email: "jane@example.com",
          techStack: "Deno and Postgres",
          _website: "",
        }),
      })
      assertEquals(res.status, 200)
      await res.body?.cancel()
      await until(() => relay.connections() > 0)
    } finally {
      await site.stop()
    }
    const files = [...Deno.readDirSync(dir)].map((e) => e.name)
    assertEquals(files.length, 1, `${files}`)
    assertEquals(
      JSON.parse(await Deno.readTextFile(`${dir}/${files[0]}`)).lead,
      {
        name: "Jane Doe",
        email: "jane@example.com",
        techStack: "Deno and Postgres",
      },
    )

    // Spawned directly: `startSite` itself fetches a page to see it is ready.
    const before = relay.connections()
    const server = new Deno.Command(Deno.execPath(), {
      args: [
        "serve",
        ...startPermissions(),
        `--allow-read=${dir}`,
        `--allow-write=${dir}`,
        "--port",
        "0",
        "_fresh/server.js",
      ],
      cwd: new URL("../", import.meta.url),
      env,
      stdin: "null",
      stdout: "null",
      stderr: "null",
    }).spawn()
    try {
      await until(() => relay.connections() > before)
      assert(relay.connections() > before, "the start never tried to mail it")
    } finally {
      server.kill("SIGTERM")
      await server.status
    }
  } finally {
    await relay.close()
    await Deno.remove(dir, { recursive: true })
  }
})
