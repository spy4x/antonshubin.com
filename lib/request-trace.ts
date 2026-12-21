// One log line per request on the routes that send mail (spy4x/homelab#334),
// so a mail in the relay's log leads to the request and the visitor behind it.
// The middleware puts the request's id and address into `ctx.state.trace`;
// the route passes that on as each mail's `trace`, and `@spy4x/email` writes
// the same id into the mail's `X-Request-Id` and its own send line.
import type { Middleware } from "fresh"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import type { State } from "./utils.ts"
import { requestIp, socketAddress } from "./rate-limit.ts"

/** The routes whose requests can send mail. */
const TRACED_PATHS = ["/api/subscribe", "/api/lead", "/subscribe/confirm"]

/**
 * Middleware that, on {@link TRACED_PATHS} only, gives the request a new
 * version 7 UUID (never the client's `X-Request-Id`) and the visitor's address
 * as `lib/rate-limit.ts`'s `requestIp` trusts it, then logs
 * `[request] <method> <path> requestId=<id> ip=<ip> outcome=<status|error>`.
 * The line holds a listed path, an HTTP method token, values made here and a
 * parsed IP address, so a visitor cannot add a line break or a field to it.
 */
export function traceRequests(
  log: (line: string) => void = console.log,
  trustedProxies?: readonly string[],
): Middleware<State> {
  return async (ctx) => {
    const path = ctx.url.pathname.replace(/\/+$/, "")
    if (!TRACED_PATHS.includes(path)) return await ctx.next()
    const trace = {
      requestId: uuidV7(),
      ip: requestIp(ctx.req, socketAddress(ctx.info), trustedProxies),
    }
    ctx.state.trace = trace
    let outcome = "error"
    try {
      const res = await ctx.next()
      outcome = String(res.status)
      return res
    } finally {
      log(
        `[request] ${ctx.req.method} ${path} requestId=${trace.requestId} ip=${trace.ip} outcome=${outcome}`,
      )
    }
  }
}
