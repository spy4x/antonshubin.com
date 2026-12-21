import { HttpError } from "@spy4x/preact-server"
import { CaseFrame } from "../../components/case-frame/case-frame.tsx"
import { genericCaseProject } from "../../content/case-page.ts"
import { renderErrorPage } from "../../error-page.tsx"
import { define } from "../../utils.ts"

/**
 * Every client project without a page of its own, at `/work/<slug>`: the shared case frame with
 * its default middle. A custom page is `routes/work/<slug>.tsx`, which is matched first. An unknown
 * slug, and a custom page's slug until its route lands, are the site's 404 page that no cache
 * keeps, so search engines drop removed project pages instead of indexing an empty 200.
 */
export const handler = define.handlers({
  async GET(ctx) {
    const project = genericCaseProject(ctx.params.slug)
    if (project) return ctx.render(<CaseFrame state={ctx.state} project={project} />)
    const response = await renderErrorPage(ctx, new HttpError(404))
    response.headers.set(`cache-control`, `no-store`)
    return response
  },
})
