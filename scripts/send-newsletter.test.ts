// Runs `scripts/send-newsletter.ts --stdin-json` as the production container
// does, against temp files, to prove the refusals hold at the script level and
// not only in `@spy4x/server/subscribers`'s `sendIssue`. SMTP points at 127.0.0.1's discard port
// and the child may only reach 127.0.0.1, so a broken guard fails the test
// instead of mailing anyone.
import { assertEquals, assertStringIncludes } from "jsr:@std/assert@^1.0.0"
import { createSubscriptionCrypto } from "@spy4x/server/subscribers"
import {
  ALREADY_SENT_EXIT_CODE,
  testSubject,
  withoutRecipients,
} from "./send-newsletter.ts"

Deno.test("withoutRecipients drops the whole to= field, spaces in a quoted address included", () => {
  const head = "[email:smtp] outcome=sent requestId=x"
  for (
    const to of [
      `"john smith"@example.com`,
      "a@example.com",
      `a@x.com,"b c"@y.com`,
    ]
  ) {
    assertEquals(withoutRecipients(`${head} to=${to}`), head, to)
  }
  assertEquals(withoutRecipients(head), head)
})

const SECRET = "t".repeat(32)
const CRYPTO = createSubscriptionCrypto({ secret: SECRET })

/** One subscriber row as the file holds it, with the key the backfill writes. */
async function keyedRow(email: string) {
  return {
    email,
    subscribedAt: "2026-01-01T00:00:00.000Z",
    key: await CRYPTO.subscriberKey(email),
  }
}

const ANNOUNCEMENT = {
  slug: "a-post",
  subject: "A post",
  html: "<p>Hello</p>",
  text: "Hello",
}

const EARLIER = {
  slug: "a-post",
  subject: "New article: A post",
  startedAt: "2026-09-25T10:00:00.000Z",
  recipients: [],
  sent: 2,
  failed: 0,
  completedAt: "2026-09-25T10:05:00.000Z",
}

/** An entry written before per-recipient marks existed. */
const LEGACY = {
  slug: "a-post",
  subject: "New article: A post",
  startedAt: "2026-09-25T10:00:00.000Z",
  sent: 2,
  failed: 0,
}

async function runSend(
  dir: string,
  subscribers: string,
  log: string | undefined,
  { extraArgs = [], env = {} }: {
    extraArgs?: string[]
    env?: Record<string, string>
  } = {},
): Promise<{ code: number; stdout: string; stderr: string; log?: string }> {
  const subscribersFile = `${dir}/subscribers.json`
  const logFile = `${dir}/newsletter-log.json`
  await Deno.writeTextFile(subscribersFile, subscribers)
  if (log !== undefined) await Deno.writeTextFile(logFile, log)
  const child = new Deno.Command(Deno.execPath(), {
    args: [
      "run",
      "--allow-read",
      `--allow-write=${dir}`,
      "--allow-env",
      "--allow-net=127.0.0.1",
      "scripts/send-newsletter.ts",
      "--stdin-json",
      ...extraArgs,
    ],
    env: {
      SUBSCRIBERS_FILE: subscribersFile,
      NEWSLETTER_LOG_FILE: logFile,
      SMTP_HOST: "127.0.0.1",
      SMTP_PORT: "9",
      SMTP_USERNAME: "site@example.com",
      SMTP_PASSWORD: "not-a-real-password",
      SMTP_FROM: "",
      UNSUBSCRIBE_SECRET: SECRET,
      ...env,
    },
    stdin: "piped",
    stdout: "piped",
    stderr: "piped",
  }).spawn()
  const writer = child.stdin.getWriter()
  await writer.write(new TextEncoder().encode(JSON.stringify(ANNOUNCEMENT)))
  await writer.close()
  const { code, stdout, stderr } = await child.output()
  let after: string | undefined
  try {
    after = await Deno.readTextFile(logFile)
  } catch (err) {
    if (!(err instanceof Deno.errors.NotFound)) throw err
  }
  return {
    code,
    stdout: new TextDecoder().decode(stdout),
    stderr: new TextDecoder().decode(stderr),
    log: after,
  }
}

Deno.test("the container send refuses a slug already in the log, exits with ALREADY_SENT_EXIT_CODE, prints no Sending line and leaves the log unchanged", async () => {
  const dir = await Deno.makeTempDir()
  try {
    const log = JSON.stringify([EARLIER])
    const subscribers = JSON.stringify([await keyedRow("one@example.com")])
    const r = await runSend(dir, subscribers, log)
    assertEquals(ALREADY_SENT_EXIT_CODE, 3)
    assertEquals(r.code, ALREADY_SENT_EXIT_CODE)
    assertStringIncludes(r.stderr, `Refused: the newsletter for "a-post"`)
    assertEquals(r.stdout.includes("Sending"), false)
    assertEquals(r.log, log)
  } finally {
    await Deno.remove(dir, { recursive: true })
  }
})

Deno.test("the container send refuses a slug whose log entry predates per-recipient marks", async () => {
  const dir = await Deno.makeTempDir()
  try {
    const log = JSON.stringify([LEGACY])
    const subscribers = JSON.stringify([await keyedRow("one@example.com")])
    const r = await runSend(dir, subscribers, log)
    assertEquals(r.code, ALREADY_SENT_EXIT_CODE)
    assertStringIncludes(r.stderr, `Refused: the newsletter for "a-post"`)
    assertEquals(r.log, log)
  } finally {
    await Deno.remove(dir, { recursive: true })
  }
})

Deno.test("--test sends only to CONTACT_EMAIL and writes no log", async () => {
  const dir = await Deno.makeTempDir()
  try {
    const subscribers = JSON.stringify([await keyedRow("one@example.com")])
    const r = await runSend(dir, subscribers, undefined, {
      extraArgs: ["--test"],
      env: { CONTACT_EMAIL: "owner@example.com" },
    })
    // The relay at the discard port refuses, so the one test copy fails: that
    // proves one mail was tried, and only that one.
    assertEquals(r.code, 1)
    assertStringIncludes(r.stdout, "Test copy done. Sent: 0, Failed: 1")
    assertStringIncludes(r.stderr, "✗ row 1:")
    assertEquals((r.stdout + r.stderr).includes("one@example.com"), false)
    assertEquals((r.stdout + r.stderr).includes("owner@example.com"), false)
    assertEquals(r.log, undefined)
  } finally {
    await Deno.remove(dir, { recursive: true })
  }
})

Deno.test("--test without CONTACT_EMAIL stops and sends nothing", async () => {
  const dir = await Deno.makeTempDir()
  try {
    const r = await runSend(dir, "[]", undefined, {
      extraArgs: ["--test"],
      env: { CONTACT_EMAIL: "" },
    })
    assertEquals(r.code, 1)
    assertStringIncludes(r.stderr, "--test needs CONTACT_EMAIL")
    assertEquals(r.log, undefined)
  } finally {
    await Deno.remove(dir, { recursive: true })
  }
})

Deno.test("the container send refuses an empty subscriber list, exits 1 and records nothing", async () => {
  const dir = await Deno.makeTempDir()
  try {
    const r = await runSend(dir, "[]", undefined)
    assertEquals(r.code, 1)
    assertStringIncludes(r.stderr, "Refused: no subscribers loaded")
    assertEquals(r.stdout.includes("Sending"), false)
    assertEquals(r.log, undefined)
  } finally {
    await Deno.remove(dir, { recursive: true })
  }
})

Deno.test("the container send exits 1 when the relay refuses the only mail, and keeps the post open for a rerun", async () => {
  const dir = await Deno.makeTempDir()
  try {
    const subscribers = JSON.stringify([await keyedRow("one@example.com")])
    const r = await runSend(dir, subscribers, undefined)
    assertEquals(r.code, 1)
    assertStringIncludes(r.stdout, "Sent: 0, Failed: 1")
    const [entry] = JSON.parse(r.log ?? "[]")
    assertEquals([entry?.slug, entry?.sent, entry?.failed], ["a-post", 0, 1])
    assertEquals(entry?.recipients, [])
    assertEquals(entry?.completedAt, undefined)
  } finally {
    await Deno.remove(dir, { recursive: true })
  }
})

Deno.test("the container send refuses while a row has no key, exits 1 and records nothing", async () => {
  const dir = await Deno.makeTempDir()
  try {
    const subscribers = JSON.stringify([
      await keyedRow("one@example.com"),
      { email: "two@example.com", subscribedAt: "2026-01-01T00:00:00.000Z" },
    ])
    const r = await runSend(dir, subscribers, undefined)
    assertEquals(r.code, 1)
    assertStringIncludes(r.stderr, "Refused: 1 of 2 subscribers have no key")
    assertStringIncludes(r.stderr, "backfill-subscriber-keys.ts")
    assertEquals(r.stderr.includes("✗ row"), false, r.stderr)
    assertEquals(r.log, undefined)
  } finally {
    await Deno.remove(dir, { recursive: true })
  }
})

Deno.test("the --test copy's subject starts with [Test] so it is not mistaken for the real issue", () => {
  assertEquals(testSubject("A post"), "[Test] A post")
})
