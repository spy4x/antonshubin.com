// The browser-only entry of site search (#485): a client input of its own in
// vite.config.ts, imported by SiteSearchLoader.tsx's inline script. Not an
// island, so a page asks for no JavaScript before its `load` event.
import { render } from "preact"
import { useEffect } from "preact/hooks"
import { openSiteSearch } from "@spy4x/preact-ui/site-search"
import SiteSearchHost from "./SiteSearchHost.tsx"

/**
 * Renders the search dialog into `container`, from the props in its
 * `data-site-search` attribute. Resolves once the dialog listens, with the
 * function that opens it.
 */
export function mount(container: HTMLElement): Promise<typeof openSiteSearch> {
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
