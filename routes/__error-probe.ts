// Throws on demand so test/server-error.test.ts can check the 500 page on the
// built server (#781). Only with SITE_ERROR_PROBE=1, which production never
// sets; otherwise it answers exactly as an unmatched URL does.
import { define } from "../lib/utils.ts"
import { handler as notFound } from "./_404.tsx"

export { default } from "./_404.tsx"

function probe() {
  if (Deno.env.get("SITE_ERROR_PROBE") === "1") throw new Error("error probe")
  return notFound.GET()
}

export const handler = define.handlers({ GET: probe, HEAD: probe })
