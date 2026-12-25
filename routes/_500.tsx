import { HttpError } from "fresh"
import { define } from "../lib/utils.ts"
import { logPageError } from "../lib/error-log.ts"
import { ServerError } from "../components/ServerError.tsx"

// Fresh renders this outside every app.use middleware, for an error thrown
// before routes/_middleware.ts runs and for the 4xx HttpError that file passes
// on; it renders the same page, with the site's headers, for an error in a
// route. Fresh logs nothing here, so a failure is logged here. A 4xx (a 405)
// is the visitor's request, not a failure.
export default define.page(function ServerErrorRoute(ctx) {
  const { error } = ctx
  if (error instanceof HttpError && error.status < 500) return <ServerError />
  return <ServerError requestId={logPageError(ctx, error)} />
})
