// The browser-only entry of site search (#485): a client input of its own in
// vite.config.ts, imported by SiteSearchLoader.tsx's inline script. Not an
// island, so a page asks for no JavaScript before its `load` event.
import { render } from "preact"
import { useEffect } from "preact/hooks"
import { openSiteSearch } from "@spy4x/preact-ui/site-search"
import SiteSearchHost from "./SiteSearchHost.tsx"

/** The longest the dialog waits for its stylesheet, in milliseconds. */
const STYLE_LIMIT = 3000

/**
 * Renders the search dialog into `container`, from the props in its
 * `data-site-search` attribute. Resolves once the dialog listens, with the
 * function that opens it.
 */
export async function mount(
  container: HTMLElement,
): Promise<typeof openSiteSearch> {
  // The library palette's rules that the site stylesheet does not have, fetched
  // here so they cost no page its first paint. The dialog waits for them, so it
  // does not show half-styled. Before the render, not after: the mounted host
  // listens for clicks and keys, which would open it early.
  let timer: number | undefined
  await Promise.race([
    import("../assets/palette-demo.css").catch(() => {}),
    new Promise<void>((done) => timer = setTimeout(done, STYLE_LIMIT)),
  ])
  clearTimeout(timer)
  const props = JSON.parse(container.dataset.siteSearch!)
  return new Promise((resolve) => {
    function Mounted() {
      // A parent's effect runs after its children's, which add the listeners.
      useEffect(() => resolve(openSiteSearch), [])
      return <SiteSearchHost {...props} />
    }
    render(<Mounted />, container)
  })
}
