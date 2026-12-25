import { asset } from "fresh/runtime"
import type { SiteSearchHostProps } from "./SiteSearchHost.tsx"

/** The built name of `search-mount.tsx`, fixed by vite.config.ts. */
const MODULE = "/assets/search-mount.js"

/**
 * Imports `search-mount.tsx` once the page has loaded and the browser is idle,
 * or at the first need: a click on a search trigger or a hotkey. That first
 * need opens the dialog when the module is in, with what was typed meanwhile;
 * until then the pressed trigger is `aria-busy` (every search entry, for a
 * hotkey), "/" and the other keys are text, Backspace edits those words, Enter
 * does nothing, and Escape or focus on another link or control cancels the
 * press. A failed import sends a waiting visitor to the link, or to `/search`
 * with the words.
 *
 * Inline, because a script file would itself be a request before `load`.
 */
const SCRIPT = `(() => {
  const root = document.querySelector("[data-site-search]")
  const { hotkeys } = JSON.parse(root.dataset.siteSearch)
  const apple = /mac|iphone|ipad|ipod/i.test(
    navigator.userAgentData?.platform || navigator.platform)
  let loading, pending, busy = []

  // Only the latest press's triggers show that they are waiting.
  const wait = (triggers) => {
    for (const trigger of busy) trigger.removeAttribute("aria-busy")
    busy = [...triggers]
    for (const trigger of busy) trigger.setAttribute("aria-busy", "true")
  }

  const cancel = () => {
    pending = undefined
    wait([])
  }

  // Focus on another link or control: the visitor has moved on, and their keys
  // belong there. A search trigger takes focus just before its own click.
  const onFocus = ({ target }) => {
    if (pending &&
      !target.closest("[data-nav-search], [data-search-trigger]") &&
      (target.isContentEditable ||
        target.closest("a[href], button, input, textarea, select"))) cancel()
  }

  // While a press waits, fetches the dialog's code beside its stylesheet: the
  // library does that when the pointer reaches its trigger's button.
  const warm = () => pending && root.querySelector("button")
    ?.dispatchEvent(new PointerEvent("pointerover", { bubbles: true }))

  const load = () => loading ||= import(root.dataset.module)
    .then((module) => module.mount(root, warm))
    .then((open) => {
      document.removeEventListener("click", onClick)
      document.removeEventListener("keydown", onKey)
      document.removeEventListener("focusin", onFocus)
      if (pending) {
        // The library may still be fetching its palette: busy until focused.
        root.addEventListener("focusin", () => wait([]), { once: true })
        open(pending.query)
      }
    }, () => {
      loading = undefined
      wait([])
      if (pending) {
        location.assign(
          pending.href || "/search?q=" + encodeURIComponent(pending.query))
      }
      pending = undefined
    })

  const onClick = (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey ||
      event.ctrlKey || event.shiftKey || event.altKey) return
    const link = event.target.closest?.(
      "[data-nav-search], [data-search-trigger]")
    if (!link) return
    event.preventDefault()
    const own = link.dataset.searchQuery || ""
    const query = own || pending?.query || ""
    // The link's address holds its own words only, not ones kept from before.
    pending = { query, href: query === own && link.href }
    wait([link])
    load()
    warm()
  }

  // A letter or "/" is matched by its physical key on a non-Latin layout.
  const is = (event, key, code) => event.key.toLowerCase() === key ||
    (event.code === code && !/^[\\x00-\\u024f]+$/.test(event.key))

  const isHotkey = (event) => {
    const target = event.target
    if (target.closest?.("dialog, [role=dialog], [role=alertdialog]") ||
      document.querySelector(":modal")) return false
    const mod = apple ? event.metaKey : event.ctrlKey
    const other = apple ? event.ctrlKey : event.metaKey
    if (hotkeys.includes("mod+k") && mod && !other && !event.altKey &&
      !event.shiftKey && is(event, "k", "KeyK")) return true
    const typing = target.isContentEditable ||
      target.matches?.("textarea, select, input:not([type=checkbox], " +
        "[type=radio], [type=button], [type=submit], [type=reset], " +
        "[type=range], [type=color], [type=file], [type=image])")
    // While a press waits, "/" is one of its words.
    return hotkeys.includes("/") && !typing && !event.ctrlKey &&
      !event.metaKey && !event.altKey && is(event, "/", "Slash") && !pending
  }

  const onKey = (event) => {
    if (event.defaultPrevented || event.isComposing || !event.key) return
    if (isHotkey(event)) {
      event.preventDefault()
      pending ||= { query: "" }
      wait(document.querySelectorAll("[data-nav-search]"))
      load()
      warm()
    } else if (!pending) {
      return
    } else if (event.key === "Escape") {
      event.preventDefault()
      cancel()
    } else if (!event.ctrlKey && !event.metaKey && !event.altKey) {
      // Typed after asking for search, before it is here. Enter changes
      // nothing, and must not press the focused link again.
      const { key } = event
      if (key === "Backspace") {
        pending = { query: [...pending.query].slice(0, -1).join("") }
      } else if (key.length === 1) {
        pending = { query: pending.query + key }
      } else if (key !== "Enter") return
      event.preventDefault()
    }
  }

  document.addEventListener("click", onClick)
  document.addEventListener("keydown", onKey)
  document.addEventListener("focusin", onFocus)
  const idle = () => "requestIdleCallback" in window
    ? requestIdleCallback(load, { timeout: 2000 })
    : setTimeout(load, 200)
  if (document.readyState === "complete") idle()
  else addEventListener("load", idle, { once: true })
})()`

/**
 * The site-wide search dialog's place in the page: its props, the module's
 * URL and the script that loads it. Rendered once, by `Layout.tsx`.
 */
export function SiteSearchLoader(props: SiteSearchHostProps) {
  return (
    <>
      <div
        data-site-search={JSON.stringify(props)}
        data-module={import.meta.env?.DEV
          // Fresh's dev server hands only `/@…` paths to Vite for a source file.
          ? "/@id/components/search-mount.tsx"
          : asset(MODULE)}
      />
      <script dangerouslySetInnerHTML={{ __html: SCRIPT }} />
    </>
  )
}
