import { eTag, ifNoneMatch } from "@std/http/etag"
import { define } from "../lib/utils.ts"
import { getSearchIndexJson } from "../lib/search-index.ts"

/** The index does not change within a process, so neither does its tag. */
let tag: Promise<string> | undefined

export const handler = define.handlers({
  async GET(ctx) {
    const json = getSearchIndexJson()
    const etag = await (tag ??= eTag(json, { weak: true }))
    if (!ifNoneMatch(ctx.req.headers.get("if-none-match"), etag)) {
      return new Response(null, { status: 304, headers: { ETag: etag } })
    }
    return new Response(json, {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        ETag: etag,
      },
    })
  },
})
