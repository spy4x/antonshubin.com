import { assertEquals, assertStringIncludes } from "jsr:@std/assert@^1.0.0"
import { leadService, validateLead } from "./lead.ts"
import { type LeadMailDeps, notifyOwner } from "./lead-mail.ts"
import { catalogItem } from "./catalog.ts"
import { fakeRelay, fakeSender, recordingLog } from "../test/fake-mail.ts"

function setup() {
  const relay = fakeRelay()
  const log = recordingLog()
  const deps: LeadMailDeps = {
    sender: fakeSender(relay),
    contactEmail: "owner@example.com",
    relay: "smtp.example.test:465",
    log,
  }
  return { relay, deps }
}

/** The route's two steps without the store: validate, then mail. */
function acceptLead(payload: unknown, deps: LeadMailDeps) {
  const result = validateLead(payload)
  if (!result.ok) {
    return {
      status: 400,
      body: { error: result.error },
      mail: Promise.resolve(false),
    }
  }
  const mail = notifyOwner(result.data, deps)
  return { status: 200, body: { ok: true }, mail }
}

// `_website` is the honeypot the form always sends empty (#733).
const LEAD = { name: "Jane Doe", techStack: "Deno", _website: "" }

Deno.test("answers 400 to an email field with a display name, and mails nothing", async () => {
  const refused = [
    `"Your-account-is-locked,verify-at-https://evil.example/x"<victim@example.com>`,
    "a<victim@example.com>",
    `"Verify at https://evil.example"<victim@example.com>`,
    "Jane <jane@example.com>",
    ["jane@example.com"],
  ]
  for (const email of refused) {
    const { relay, deps } = setup()
    const outcome = acceptLead({ ...LEAD, email }, deps)
    await outcome.mail
    assertEquals([outcome.status, outcome.body], [400, {
      error: "Valid email is required",
    }], JSON.stringify(email))
    assertEquals(relay.mails.length, 0, JSON.stringify(email))
  }
})

Deno.test("mails the owner a lead whose email field is a bare address", async () => {
  const { relay, deps } = setup()
  const outcome = acceptLead({ ...LEAD, email: " jane@example.com " }, deps)
  await outcome.mail
  assertEquals([outcome.status, outcome.body], [200, { ok: true }])
  assertEquals(relay.mails.length, 1)
  assertStringIncludes(
    String(relay.mails[0].text),
    "New audit request from Jane Doe (jane@example.com):",
  )
})

Deno.test("mails a lead posted with a catalog slug with that service on its own line", async () => {
  const { relay, deps } = setup()
  const outcome = acceptLead({
    ...LEAD,
    email: "jane@example.com",
    service: "codebase-health-audit",
  }, deps)
  await outcome.mail
  assertEquals(outcome.status, 200)
  assertEquals(
    relay.mails[0].text,
    "New audit request from Jane Doe (jane@example.com):\n\n" +
      `Service: ${
        catalogItem("codebase-health-audit").shortTitle
      } (codebase-health-audit)\n\nDeno`,
  )
})

Deno.test("drops a service value that is not a catalog slug and still mails the lead", async () => {
  for (const service of ["<script>x</script>", "retired-slug", 42, ""]) {
    const { relay, deps } = setup()
    const outcome = acceptLead(
      { ...LEAD, email: "jane@example.com", service },
      deps,
    )
    await outcome.mail
    assertEquals(outcome.status, 200, JSON.stringify(service))
    assertEquals(
      relay.mails[0].text,
      "New audit request from Jane Doe (jane@example.com):\n\nDeno",
      JSON.stringify(service),
    )
  }
})

Deno.test("leadService returns a catalog item's slug and short title, and nothing for an unknown value", () => {
  assertEquals(leadService("zero-to-production-saas-mvp"), {
    slug: "zero-to-production-saas-mvp",
    shortTitle: catalogItem("zero-to-production-saas-mvp").shortTitle,
  })
  assertEquals(leadService("free-architecture-audit"), undefined)
  assertEquals(leadService(undefined), undefined)
})

Deno.test("refuses a brief that holds only the service prefill, and mails nothing", async () => {
  const slug = "codebase-health-audit"
  const prefill = `About: ${catalogItem(slug).shortTitle}\n\n`
  for (const techStack of [prefill, `  ${prefill.trim()}  `]) {
    const { relay, deps } = setup()
    const outcome = acceptLead(
      { ...LEAD, email: "jane@example.com", service: slug, techStack },
      deps,
    )
    await outcome.mail
    assertEquals([outcome.status, outcome.body], [400, {
      error: "Tech stack description is required",
    }])
    assertEquals(relay.mails.length, 0)
  }
  // With text beyond the prefill, the same brief goes out.
  const { relay, deps } = setup()
  const outcome = acceptLead({
    ...LEAD,
    email: "jane@example.com",
    service: slug,
    techStack: `${prefill}A Deno app`,
  }, deps)
  await outcome.mail
  assertEquals(outcome.status, 200)
  assertEquals(relay.mails.length, 1)
})

Deno.test("refuses a filled honeypot and accepts an empty or blank one", () => {
  const lead = { ...LEAD, email: "jane@example.com" }
  assertEquals(
    validateLead({ ...lead, _website: "https://spam.example.com" }).ok,
    false,
  )
  assertEquals(validateLead({ ...lead, _website: "   " }).ok, true)
  assertEquals(validateLead({ ...lead, _website: "" }).ok, true)
})

Deno.test("refuses a lead posted without the honeypot field, and mails nothing", async () => {
  const { relay, deps } = setup()
  const { _website: _, ...withoutTrap } = LEAD
  const outcome = acceptLead(
    { ...withoutTrap, email: "jane@example.com" },
    deps,
  )
  await outcome.mail
  assertEquals([outcome.status, outcome.body], [400, {
    error: "Invalid request",
  }])
  assertEquals(relay.mails.length, 0)
})

Deno.test("mails where the visitor found me on its own line, and nothing for an unknown choice", async () => {
  for (
    const [source, line] of [
      ["other", "Found me via: Other: A podcast\n\n"],
      ["<b>x</b>", ""],
    ]
  ) {
    const { relay, deps } = setup()
    const outcome = acceptLead({
      ...LEAD,
      email: "jane@example.com",
      source,
      sourceOther: "A podcast",
    }, deps)
    await outcome.mail
    assertEquals(outcome.status, 200)
    assertEquals(
      relay.mails[0].text,
      `New audit request from Jane Doe (jane@example.com):\n\n${line}Deno`,
      source,
    )
  }
})

Deno.test("refuses a brief sent under 3 s after the form mounted, and no other", () => {
  const lead = { ...LEAD, email: "jane@example.com" }
  const cases: [Record<string, unknown>, boolean][] = [
    [{ _elapsed: 2999 }, false],
    [{ _elapsed: -1 }, false],
    [{ _elapsed: 3000 }, true],
    [{}, true],
    [{ _elapsed: "soon" }, true],
    [{ _elapsed: null }, true],
    [{ _elapsed: NaN }, true],
    // A page open during the deploy still sends `_t`, here from a fast clock.
    [{ _t: Date.now() + 5 * 60_000 }, true],
  ]
  for (const [extra, ok] of cases) {
    assertEquals(
      validateLead({ ...lead, ...extra }).ok,
      ok,
      `${Object.entries(extra)}`,
    )
  }
  assertEquals(validateLead({ ...lead, _elapsed: 1 }), {
    ok: false,
    error: "Please wait a moment before submitting",
  })
})

Deno.test("accepts a name of 200 characters and refuses 201, counted without outer spaces", () => {
  const lead = { ...LEAD, email: "jane@example.com" }
  for (const name of ["n".repeat(200), `  ${"n".repeat(200)}  `]) {
    assertEquals(validateLead({ ...lead, name }).ok, true)
  }
  assertEquals(validateLead({ ...lead, name: "n".repeat(201) }), {
    ok: false,
    error: "Shorten your name to 200 characters or fewer",
  })
})

Deno.test("accepts a description of 10,000 characters and refuses 10,001, counted without outer spaces", () => {
  const lead = { ...LEAD, email: "jane@example.com" }
  for (const techStack of ["d".repeat(10_000), `\n ${"d".repeat(10_000)} \n`]) {
    assertEquals(validateLead({ ...lead, techStack }).ok, true)
  }
  assertEquals(validateLead({ ...lead, techStack: "d".repeat(10_001) }), {
    ok: false,
    error: "Shorten your description to 10,000 characters or fewer",
  })
})
