import { assertEquals } from "jsr:@std/assert@^1.0.0"
import {
  ANALYTICS_OPT_OUT_KEY,
  analyticsAllowed,
  analyticsOptedOut,
  eventAttrs,
  linkEvent,
  outboundTo,
  track,
  trackCaseTry,
  trackPostTry,
} from "./analytics.ts"

Deno.test("eventAttrs puts each set property in its own data-umami-event-<key> attribute", () => {
  assertEquals(eventAttrs("book", { place: "hero", item: undefined }), {
    "data-umami-event": "book",
    "data-umami-event-place": "hero",
  })
  assertEquals(eventAttrs("not-found"), { "data-umami-event": "not-found" })
})

Deno.test("outboundTo names the site a link leaves for, and null for this site", () => {
  assertEquals(outboundTo("https://github.com/spy4x/mig"), "github")
  assertEquals(outboundTo("https://www.upwork.com/freelancers/x"), "upwork")
  assertEquals(outboundTo("mailto:someone@example.com"), "email")
  assertEquals(
    outboundTo("https://dash.antonshubin.com/"),
    "dash",
  )
  assertEquals(outboundTo("https://www.example.org/x"), "example.org")
  assertEquals(outboundTo("https://antonshubin.com/work"), null)
  assertEquals(outboundTo("/work"), null)
  assertEquals(outboundTo("#brief"), null)
})

Deno.test("linkEvent tells a brief, a Book, another page and another site apart", () => {
  assertEquals(linkEvent("/book#brief", { place: "band" }), {
    "data-umami-event": "brief",
    "data-umami-event-place": "band",
  })
  assertEquals(linkEvent("/#audit-form")["data-umami-event"], "brief")
  assertEquals(linkEvent("/book?service=x")["data-umami-event"], "book")
  assertEquals(linkEvent("/how-i-work", { place: "band" }), {
    "data-umami-event": "cta",
    "data-umami-event-place": "band",
    "data-umami-event-target": "/how-i-work",
  })
  assertEquals(linkEvent("https://t.me/x", { item: "rostok" }), {
    "data-umami-event": "outbound",
    "data-umami-event-to": "telegram",
    "data-umami-event-item": "rostok",
  })
})

Deno.test("the unsubscribe and payment pages are never tracked, other pages are", () => {
  for (
    const path of [
      "/unsubscribe",
      "/unsubscribe/",
      "/subscribe/confirm",
      "/subscribe/confirm/",
      "/pay",
      "/pay/",
    ]
  ) {
    assertEquals(analyticsAllowed(path), false, path)
  }
  for (const path of ["/", "/payments", "/blog/pay", "/book"]) {
    assertEquals(analyticsAllowed(path), true, path)
  }
})

Deno.test("early events retain properties and count once when the tracker loads", () => {
  const g = globalThis as { umami?: unknown; document?: unknown }
  const script = new EventTarget()
  const calls: unknown[][] = []
  try {
    g.document = { readyState: "interactive", querySelector: () => null }
    track("calendar-failed")
    g.document = { readyState: "complete", querySelector: () => script }
    track("call-booked")
    g.document = { readyState: "interactive", querySelector: () => script }
    track("brief-sent", { service: "codebase-health-audit" })
    track("calendar-shown")
    g.umami = { track: (...args: unknown[]) => calls.push(args) }
    script.dispatchEvent(new Event("load"))
    script.dispatchEvent(new Event("load"))
    assertEquals(calls, [
      ["brief-sent", { service: "codebase-health-audit" }],
      ["calendar-shown"],
    ])
  } finally {
    delete g.document
    delete g.umami
  }
})

Deno.test("a blocked tracker discards events and a stalled one holds at most 64", () => {
  const g = globalThis as { umami?: unknown; document?: unknown }
  let script = new EventTarget()
  const calls: unknown[][] = []
  try {
    g.document = { readyState: "interactive", querySelector: () => script }
    track("calendar-failed")
    script.dispatchEvent(new Event("error"))
    script = new EventTarget()
    for (let i = 0; i < 65; i++) track("calendar-shown")
    g.umami = { track: (...args: unknown[]) => calls.push(args) }
    script.dispatchEvent(new Event("load"))
    assertEquals(calls, Array(64).fill(["calendar-shown"]))
  } finally {
    delete g.document
    delete g.umami
  }
})

Deno.test("track sends properties to Umami and never throws when Umami does", () => {
  const g = globalThis as { umami?: unknown }
  const calls: unknown[][] = []
  try {
    g.umami = { track: (...args: unknown[]) => calls.push(args) }
    track("brief-sent", { service: "codebase-health-audit" })
    track("call-booked")
    track("brief-sent", { service: undefined })
    assertEquals(calls, [
      ["brief-sent", { service: "codebase-health-audit" }],
      ["call-booked"],
      ["brief-sent"],
    ])
    g.umami = {
      track: () => {
        throw new Error("blocked")
      },
    }
    track("call-booked")
    delete g.umami
    track("call-booked")
    Object.defineProperty(g, "umami", {
      configurable: true,
      get() {
        throw new Error("blocked")
      },
    })
    track("call-booked")
  } finally {
    delete g.umami
  }
})

Deno.test("trackPostTry sends post-try once per post and component in a page view", () => {
  const g = globalThis as { umami?: unknown }
  const calls: unknown[][] = []
  try {
    g.umami = { track: (...args: unknown[]) => calls.push(args) }
    trackPostTry("post-a", "Gauge")
    trackPostTry("post-a", "Gauge")
    trackPostTry("post-a", "Meter")
    trackPostTry("post-b", "Gauge")
    trackPostTry("post-a", "Meter")
    assertEquals(calls, [
      ["post-try", { item: "post-a", part: "Gauge" }],
      ["post-try", { item: "post-a", part: "Meter" }],
      ["post-try", { item: "post-b", part: "Gauge" }],
    ])
  } finally {
    delete g.umami
  }
})

Deno.test("trackCaseTry sends case-try once per project, part and step in a page view", () => {
  const g = globalThis as { umami?: unknown }
  const calls: unknown[][] = []
  try {
    g.umami = { track: (...args: unknown[]) => calls.push(args) }
    trackCaseTry("sogroya", "tour", "consent")
    trackCaseTry("sogroya", "tour", "consent")
    trackCaseTry("sogroya", "tour", "schedule")
    trackCaseTry("roley", "tour", "consent")
    trackCaseTry("sogroya", "tour", "schedule")
    assertEquals(calls, [
      ["case-try", { item: "sogroya", part: "tour", step: "consent" }],
      ["case-try", { item: "sogroya", part: "tour", step: "schedule" }],
      ["case-try", { item: "roley", part: "tour", step: "consent" }],
    ])
  } finally {
    delete g.umami
  }
})

Deno.test("the opt-out key is the one Umami's tracker reads", () => {
  // The tracker script is not ours and no test loads it: a different key
  // would store the choice and keep counting.
  assertEquals(ANALYTICS_OPT_OUT_KEY, "umami.disabled")
})

Deno.test("analyticsOptedOut counts only a non-empty stored value, as Umami's tracker does", () => {
  // The tracker skips counting only when the key holds a truthy string, so an
  // empty value must read as "counted" here too, or `/privacy` would say the
  // counting is off while the tracker keeps counting.
  const before = localStorage.getItem(ANALYTICS_OPT_OUT_KEY)
  try {
    const cases: [string | null, boolean][] = [
      [null, false],
      ["", false],
      ["1", true],
      ["0", true],
    ]
    for (const [stored, optedOut] of cases) {
      if (stored === null) localStorage.removeItem(ANALYTICS_OPT_OUT_KEY)
      else localStorage.setItem(ANALYTICS_OPT_OUT_KEY, stored)
      assertEquals(
        analyticsOptedOut(),
        optedOut,
        `stored ${JSON.stringify(stored)}`,
      )
    }
  } finally {
    if (before === null) localStorage.removeItem(ANALYTICS_OPT_OUT_KEY)
    else localStorage.setItem(ANALYTICS_OPT_OUT_KEY, before)
  }
})
