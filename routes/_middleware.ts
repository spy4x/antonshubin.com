import { h, type VNode } from "preact"
import { HttpError } from "fresh"
import { logPageError } from "../lib/error-log.ts"
import { referrerPolicyFor } from "../lib/referrer.ts"
import type { State } from "../lib/utils.ts"
import { ServerError } from "../components/ServerError.tsx"

// Renders the error page when a route throws, and sets Referrer-Policy and
// X-Robots-Tag per path and status. Leaving analytics out for known bots
// happens at render time in routes/_app.tsx (see lib/bots.ts), not here, so no
// response body is read or rewritten.
export async function handler(
  ctx: {
    req: Request
    url: URL
    state: State
    error: unknown
    next: () => Promise<Response>
    render: (vnode: VNode, init?: ResponseInit) => Promise<Response>
  },
): Promise<Response> {
  const pathname = ctx.url.pathname
  // "/unsubscribe/" serves the same page as "/unsubscribe", so it gets the
  // same headers.
  const page = pathname.replace(/\/+$/, "") || "/"

  let res: Response
  try {
    res = await ctx.next()
  } catch (err) {
    // A 4xx HttpError (a missing slug) goes on to Fresh's not-found page.
    if (err instanceof HttpError && err.status < 500) throw err
    // Fresh's own _500 page runs outside main.ts's CSP and cache middlewares
    // and logs nothing (#781), so render it here and let them see it.
    const requestId = logPageError(ctx, err)
    ctx.error = err
    const status = err instanceof HttpError ? err.status : 500
    const errorPage = h(ServerError, { requestId }) as VNode
    res = await ctx.render(errorPage, { status })
  }

  // A page whose URL carries a token sends only its origin as Referer, so the token (which
  // holds the subscriber's address) never reaches the next page's analytics.
  const referrer = referrerPolicyFor(pathname)
  if (referrer) res.headers.set("Referrer-Policy", referrer)

  // ── X-Robots-Tag per path ────────────────────────────
  if (
    pathname === "/pay" || pathname.startsWith("/pay/") ||
    page === "/unsubscribe" || page === "/subscribe/confirm"
  ) {
    res.headers.set("X-Robots-Tag", "noindex, nofollow")
  } else if (res.status >= 400) {
    // routes/[...path].tsx sends every unmatched URL through here, so a 404
    // for /no-such-page or /img/nope.png must not invite indexing.
    res.headers.set("X-Robots-Tag", "noindex")
  } else {
    res.headers.set(
      "X-Robots-Tag",
      "index, follow, max-snippet:-1, max-image-preview:large",
    )
  }

  return res
}
