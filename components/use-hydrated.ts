import { useEffect, useState } from "preact/hooks"

/**
 * `true` once the island has mounted in the browser, `undefined` before (and
 * in the server HTML). Put it on an island's root as `data-hydrated`: effects
 * run after Preact attached the island's handlers, so the browser tests'
 * `waitUntilHydrated` (`test/browser.ts`) can wait on the attribute instead of
 * Preact's internals.
 */
export function useHydrated(): true | undefined {
  const [hydrated, setHydrated] = useState(false)
  useEffect(() => setHydrated(true), [])
  return hydrated || undefined
}
