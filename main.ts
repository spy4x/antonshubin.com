import { App, staticFiles } from "fresh"
import { options } from "preact"
import {
  isCurrentImageVersion,
  setImageVersions,
  versionPicture,
} from "./lib/image-versions.ts"
import type { State } from "./lib/utils.ts"
import { buildCsp, originOf, readFreshNonce } from "./lib/csp.ts"
import { SCHEDULE_URL, UMAMI_PRECONNECT_ORIGIN } from "./lib/config.ts"
import { cacheControlFor } from "./lib/cache-control.ts"
import { redirectTarget } from "./lib/redirects.ts"
import { siteCsrf } from "./lib/csrf.ts"
import { traceRequests } from "./lib/request-trace.ts"
import { serveVideo } from "./lib/video-files.ts"
import { leadOutbox } from "./lib/site-outbox.ts"
import { dropModulePreload, hasLateScripts } from "./lib/late-scripts.ts"
import { decodableRequest } from "./lib/decodable-request.ts"
import { getSearchIndexJson } from "./lib/search-index.ts"

// The built server calls `app.handler()`; see lib/decodable-request.ts.
class SiteApp extends App<State> {
  override handler(): ReturnType<App<State>["handler"]> {
    const handle = super.handler()
    return (req, info) => handle(decodableRequest(req), info)
  }
}

export const app = new SiteApp()

// Every picture the server draws carries its content version
// (lib/image-versions.ts). vite.config.ts defines the map at build; without a
// build (a test importing this module) there is none.
declare const __IMAGE_VERSIONS__: Record<string, string> | undefined
if (typeof __IMAGE_VERSIONS__ !== "undefined") {
  setImageVersions(__IMAGE_VERSIONS__)
}
// Runs before Fresh's hook, installed when "fresh" was imported above.
const freshVNodeHook = options.vnode
options.vnode = (vnode) => {
  versionPicture(vnode)
  freshVNodeHook?.(vnode)
}

// Briefs a restart left unmailed are retried at once (#1087). Not awaited, so
// it never delays serving; it never throws.
leadOutbox.start()

// www → non-www redirect (301 permanent)
app.use(async (ctx) => {
  const hostname = ctx.url.hostname
  if (hostname.startsWith("www.")) {
    const target = new URL(ctx.url)
    target.hostname = hostname.slice(4)
    return Response.redirect(target.toString(), 301)
  }
  return await ctx.next()
})

// Content-Security-Policy (#177) — every response, not just pages. Own
// middleware instead of Fresh's csp() — see lib/csp.ts's header for why.
// SCHEDULE_URL/UMAMI_URL don't change per request, so their origins are
// computed once here rather than on every response.
const SCHEDULE_ORIGIN = originOf(SCHEDULE_URL)
app.use(async (ctx) => {
  const res = await ctx.next()
  const nonce = readFreshNonce(res)
  res.headers.set(
    "Content-Security-Policy",
    buildCsp({
      nonce,
      umamiOrigin: UMAMI_PRECONNECT_ORIGIN,
      scheduleOrigin: SCHEDULE_ORIGIN,
    }),
  )
  return res
})

// Pages whose scripts wait for the HTML instead of racing the stylesheet
// (lib/late-scripts.ts).
app.use(async (ctx) => {
  const res = await ctx.next()
  if (hasLateScripts(ctx.url.pathname)) dropModulePreload(res.headers)
  return res
})

// Cache middleware: Cache-Control per response (lib/cache-control.ts).
app.use(async (ctx) => {
  const resp = await ctx.next()

  const cacheControl = cacheControlFor({
    pathname: ctx.url.pathname,
    status: resp.status,
    current: resp.headers.get("Cache-Control"),
    versioned: isCurrentImageVersion(ctx.url),
  })
  if (cacheControl) resp.headers.set("Cache-Control", cacheControl)
  return resp
})

// Trailing-slash post/project URLs and retired slugs (#193) — placed after
// the CSP and cache middlewares above, so a redirect response still gets
// their headers: returning here without calling ctx.next() still lets those
// two middlewares' post-ctx.next() code run, since they already called
// ctx.next() and are waiting on it to resolve (see main.ts's own header rule
// in docs/csp.md — change headers on the response ctx.next() returned, never
// rebuild it; this middleware is the thing ctx.next() resolves to for them).
app.use(async (ctx) => {
  const target = redirectTarget(ctx.url.pathname)
  if (!target) return await ctx.next()
  return new Response(null, {
    status: 301,
    headers: { Location: target + ctx.url.search },
  })
})

// One log line, with an id and the visitor's address, per request to a route
// that sends mail; before the CSRF guard, so its refusals are logged too.
app.use(traceRequests())

// Cross-site POSTs to the mailing and unsubscribe routes answer 403 (#253).
app.use(siteCsrf())

// A clip under /video/* answers a Range request with 206 (#454): Safari
// plays an MP4 only that way, and staticFiles() ignores Range.
app.use(serveVideo)

app.use(staticFiles())

// Built before the server answers: otherwise the first search or missing
// address after a start waits for it.
getSearchIndexJson()

// Include file-system based routes here
app.fsRoutes()
