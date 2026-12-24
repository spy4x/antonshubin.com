// Rendered-site guard for spy4x/homelab#334: every mail a form route sends
// carries the id of the request that caused it, and that request's own log
// line names the visitor's address. The relay is port 1 on loopback, which
// refuses at once, so each send is logged as failed and nothing is mailed.
import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import { startSite } from "./harness.ts"
import { createConfirmToken } from "./subscription-tokens.ts"

const SECRET = "t".repeat(32)

Deno.test("each mail a form route sends logs the request id whose request line names the visitor's address", async () => {
  const dir = await Deno.makeTempDir()
  try {
    await Deno.writeTextFile(`${dir}/subscribers.json`, "[]")
    const site = await startSite({
      env: {
        SUBSCRIBERS_FILE: `${dir}/subscribers.json`,
        LEADS_FAILED_FILE: `${dir}/leads-failed.jsonl`,
        UNSUBSCRIBE_SECRET: SECRET,
        CONTACT_EMAIL: "owner@example.com",
        SMTP_HOST: "127.0.0.1",
        SMTP_PORT: "1",
        SMTP_USERNAME: "site@example.com",
        SMTP_PASSWORD: "not-a-real-password",
      },
    })
    try {
      const post = async (
        path: string,
        ip: string,
        type: string,
        body: string,
      ) => {
        const res = await site.get(path, {
          method: "POST",
          // A client-chosen id must never become the request's id.
          headers: {
            "content-type": type,
            "x-real-ip": ip,
            "x-request-id": ip,
          },
          body,
        })
        await res.body?.cancel()
      }
      const json = "application/json"
      await post(
        "/api/subscribe",
        "203.0.113.1",
        json,
        JSON.stringify({ email: "reader@example.com", "hp-field": "" }),
      )
      await post(
        "/api/lead",
        "203.0.113.2",
        json,
        JSON.stringify({
          name: "Jane Doe",
          email: "jane@example.com",
          techStack: "Deno and Postgres",
          _website: "",
        }),
      )
      await post(
        "/subscribe/confirm",
        "203.0.113.3",
        "application/x-www-form-urlencoded",
        new URLSearchParams({
          token: await createConfirmToken("new@example.com", SECRET),
        }).toString(),
      )

      // Each mail goes out after the answer; wait for all four (10 s cap).
      const sends = () =>
        site.stdout().split("\n").filter((l) => l.startsWith("[email:smtp]"))
      for (let i = 0; i < 100 && sends().length < 4; i++) {
        await new Promise((resolve) => setTimeout(resolve, 100))
      }

      // The send line names no recipient since @spy4x/email 1.152.0 (a log
      // keeps no subscriber's address), so each route's mails are counted.
      const expected: [string, string, number][] = [
        ["/api/subscribe", "203.0.113.1", 1],
        ["/api/lead", "203.0.113.2", 1],
        ["/subscribe/confirm", "203.0.113.3", 2],
      ]
      for (const [path, ip, count] of expected) {
        const line = site.stdout().split("\n").find((l) =>
          l.startsWith(`[request] POST ${path} `)
        )
        const id = line?.match(/ requestId=(\S+) /)?.[1]
        assert(id && id !== ip, `${path}: no request line with its own id`)
        assert(line?.includes(` ip=${ip} `), `${path}: ${line}`)
        const mailed = sends()
          .filter((l) => l.includes(` requestId=${id} ip=${ip}`))
        assertEquals(mailed.length, count, `${path}: ${sends().join("\n")}`)
        assert(
          mailed.every((l) => !l.includes(" to=")),
          `${path}: a send line names a recipient`,
        )
      }
    } finally {
      await site.stop()
    }
  } finally {
    await Deno.remove(dir, { recursive: true })
  }
})
