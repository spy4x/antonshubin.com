/**
 * Whether a page's islands matter only once a visitor presses something
 * (#456, #508): the `/tools` hub (with or without the trailing slash) and
 * every `/tools/<slug>` page play a clip, copy a command or load a demo on a
 * press, and nothing on their first screen needs a script. Fresh announces
 * every island script in a `Link: …; rel="modulepreload"` header, so the
 * browser fetches them beside the stylesheet and the hero poster the first
 * paint waits for; on a slow connection that cost the hub about 250 ms of
 * LCP. Without the header the scripts load when the parser reaches Fresh's
 * boot script at the end of the body.
 */
export function hasLateScripts(pathname: string): boolean {
  return pathname === "/tools" || pathname.startsWith("/tools/")
}

/**
 * Removes the `rel="modulepreload"` entries from a `Link` header and keeps
 * any other entry; deletes the header when none is left. Entries are split
 * on the commas between them, which a URL in angle brackets never holds here
 * (Fresh writes `/assets/<name>.js` paths).
 */
export function dropModulePreload(headers: Headers): void {
  const link = headers.get("link")
  if (!link) return
  const kept = link.split(/,\s*(?=<)/).filter((entry) =>
    !/rel="?modulepreload"?/i.test(entry)
  )
  if (kept.length === 0) headers.delete("link")
  else headers.set("link", kept.join(", "))
}
