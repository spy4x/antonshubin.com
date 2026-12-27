import { uuidV7 } from "@spy4x/platform/universal/uuid"
import type { State } from "./utils.ts"

/**
 * Logs a failed page as `[error] <method> <path> requestId=<id>` and the error,
 * and returns the id for the error page to show (#1121). A mail route's error
 * keeps the id of its `[request]` line (lib/request-trace.ts). The path comes
 * without its query, which carries a token on the confirm and unsubscribe links.
 */
export function logPageError(
  ctx: { req: Request; url: URL; state: State },
  err: unknown,
): string {
  const requestId = ctx.state.trace?.requestId ?? uuidV7()
  // Through `%s`: console reads `%c` and `%s` in its first argument as format
  // codes, and a percent-encoded path would swallow the error.
  console.error(
    "%s",
    `[error] ${ctx.req.method} ${ctx.url.pathname} requestId=${requestId}`,
    err,
  )
  return requestId
}
