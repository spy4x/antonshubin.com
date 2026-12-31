import { HttpError } from "@spy4x/preact-server"
import { ToolFrame } from "../../components/tool-frame/tool-frame.tsx"
import { TOOL_PAGES } from "../../content/tool-page.ts"
import { define } from "../../utils.ts"

/** `/tools/<slug>`. Any other slug is the 404 page, which `pageMiddleware` keeps out of caches. */
export const handler = define.handlers({
  GET(ctx) {
    const slug = TOOL_PAGES.find((page) => page === ctx.params.slug)
    if (!slug) throw new HttpError(404)
    return ctx.render(<ToolFrame state={ctx.state} slug={slug} />)
  },
})
