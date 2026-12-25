import { define } from "../lib/utils.ts"
import { getSearchIndexJson } from "../lib/search-index.ts"

export const handler = define.handlers({
  GET() {
    return new Response(getSearchIndexJson(), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
      },
    })
  },
})
