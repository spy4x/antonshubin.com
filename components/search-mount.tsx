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
 * `data-site-search` attribute. Resolves once the dialog listens and its
 * stylesheet is in, with the function that opens it. `warm` is called once the
 * library's trigger is there to be reached.
 */
export async function mount(
  container: HTMLElement,
  warm: () => unknown,
): Promise<typeof openSiteSearch> {
  // The library palette's rules that the site stylesheet does not have, fetched
  // here so they cost no page its first paint. Opening waits for them, so the
  // dialog does not show half-styled. The render does not wait, so the dialog's
  // code can download meanwhile. The mounted host and library cannot open it
  // early: the loader's `document` listeners, added first, prevent every click
  // and hotkey until then, and both skip a prevented event.
  let timer: number | undefined
  const styled = Promise.race([
    import("../assets/palette-demo.css").catch(() => {}),
    new Promise<void>((done) => timer = setTimeout(done, STYLE_LIMIT)),
  ])
  const props = JSON.parse(container.dataset.siteSearch!)
  const listening = new Promise<typeof openSiteSearch>((resolve) => {
    function Mounted() {
      // A parent's effect runs after its children's, which add the listeners.
      useEffect(() => {
        resolve(openSiteSearch)
        // The library's trigger becomes a button one render after mounting.
        setTimeout(warm)
      }, [])
      return <SiteSearchHost {...props} />
    }
    render(<Mounted />, container)
  })
  await styled
  clearTimeout(timer)
  return listening
}
