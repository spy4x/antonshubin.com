import { asset } from "fresh/runtime"
import type { SiteSearchHostProps } from "./SiteSearchHost.tsx"

/** The built name of `search-mount.tsx`, fixed by vite.config.ts. */
const MODULE = "/assets/search-mount.js"

/**
 * Imports `search-mount.tsx` once the page has loaded and the browser is idle,
 * or at the first need: a click on a search trigger or a hotkey. That first
 * need opens the dialog when the module is in, with what was typed meanwhile.
 * The keys and clicks it takes are the ones the mounted dialog takes. A failed
 * import sends a waiting visitor to the link, or to `/search`.
 *
 * Inline, because a script file would itself be a request before `load`.
 */
const SCRIPT = `(() => {
  const root = document.querySelector("[data-site-search]")
  const { hotkeys } = JSON.parse(root.dataset.siteSearch)
  const apple = /mac|iphone|ipad|ipod/i.test(
    navigator.userAgentData?.platform || navigator.platform)
  let loading, pending

  const load = () => loading ||= import(root.dataset.module)
    .then((module) => module.mount(root))
    .then((open) => {
      document.removeEventListener("click", onClick)
      document.removeEventListener("keydown", onKey)
      if (pending) open(pending.query)
    }, () => {
      loading = undefined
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
    pending = { query: link.dataset.searchQuery || "", href: link.href }
    load()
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
    return hotkeys.includes("/") && !typing && !event.ctrlKey &&
      !event.metaKey && !event.altKey && is(event, "/", "Slash")
  }

  const onKey = (event) => {
    if (event.defaultPrevented || event.isComposing || !event.key) return
    if (isHotkey(event)) {
      event.preventDefault()
      pending ||= { query: "" }
      load()
    } else if (pending && event.key.length === 1 && !event.ctrlKey &&
      !event.metaKey && !event.altKey) {
      // Typed after asking for search, before it is here.
      event.preventDefault()
      pending = { query: pending.query + event.key }
    }
  }

  document.addEventListener("click", onClick)
  document.addEventListener("keydown", onKey)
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
