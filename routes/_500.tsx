import { define } from "../lib/utils.ts"
import { ServerError } from "../components/ServerError.tsx"

// Fresh renders this outside every app.use middleware, so it only shows for
// an error thrown before routes/_middleware.ts runs; that file renders the
// same page, with the site's headers, for an error in a route.
export default define.page(function ServerErrorRoute() {
  return <ServerError />
})
