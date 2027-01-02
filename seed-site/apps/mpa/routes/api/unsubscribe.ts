import { FORM_ACTIONS } from "@ui/progressive.tsx"
import { define } from "../../utils.ts"

/**
 * `GET /api/unsubscribe`: the address the newsletter's oldest mails link. It moves to the
 * unsubscribe page with the link's token and nothing else of its query. It removes no one.
 */
export const handler = define.handlers({
  GET(ctx) {
    const token = ctx.url.searchParams.get(`token`)
    const query = token ? `?token=${encodeURIComponent(token)}` : ``
    return ctx.redirect(`${FORM_ACTIONS.unsubscribe}${query}`, 301)
  },
})
