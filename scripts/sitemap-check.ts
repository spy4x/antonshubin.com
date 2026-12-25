/**
 * Post-deploy check that every page in the sitemap answers 200 (#1121). The
 * deploy only warns: a failing page never rolls it back (scripts/deploy.ts).
 */

import { CHECK_TIMEOUT_MS } from "./build-id-check.ts"

/** How many pages are asked at once: the container has half a CPU. */
const AT_ONCE = 4

/**
 * Asks `domain` once for every page its sitemap lists, past Cloudflare's cache
 * and without following redirects. `failing` holds one line per page that did
 * not answer 200, in sitemap order; `total` counts the pages asked. Throws when
 * the sitemap does not answer 200 or lists no page.
 */
export async function failingSitemapPages(
  domain: string,
  fetch: typeof globalThis.fetch = globalThis.fetch,
  timeoutMs = CHECK_TIMEOUT_MS,
): Promise<{ total: number; failing: string[] }> {
  const get = (address: string) => {
    const url = new URL(address)
    url.searchParams.set("deploy-check", String(Date.now()))
    return fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
    })
  }

  const sitemap = await get(`https://${domain}/sitemap.xml`)
  if (sitemap.status !== 200) {
    await sitemap.body?.cancel()
    throw new Error(`sitemap.xml answered ${sitemap.status}`)
  }
  const pages = Array.from(
    (await sitemap.text()).matchAll(/<loc>([^<]+)<\/loc>/g),
    (m) => m[1],
  )
  if (pages.length === 0) throw new Error("sitemap.xml lists no page")

  const problems: (string | undefined)[] = []
  let next = 0
  const askInTurn = async () => {
    while (next < pages.length) {
      const i = next++
      const { pathname } = new URL(pages[i])
      try {
        const res = await get(pages[i])
        await res.body?.cancel()
        if (res.status !== 200) {
          problems[i] = `${pathname} answered ${res.status}`
        }
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error)
        problems[i] = `${pathname} did not answer: ${reason}`
      }
    }
  }
  await Promise.all(Array.from({ length: AT_ONCE }, askInTurn))

  return {
    total: pages.length,
    failing: problems.filter((line) => line !== undefined),
  }
}
