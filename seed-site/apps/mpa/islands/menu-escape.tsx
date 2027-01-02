import { useEffect } from "preact/hooks"

/**
 * Closes the header's open menu on Escape and hands focus back to its button, as the old site's
 * phone menu does. The menu is a `<details>`, which opens and closes without JavaScript but ignores
 * Escape. `SiteHeader` handles the key itself only when the whole header is an island, and its brand
 * and actions are not data an island can take.
 */
export default function MenuEscape(): null {
  useEffect(() => {
    const close = (event: KeyboardEvent) => {
      if (event.key !== `Escape`) return
      const menu = document.querySelector<HTMLDetailsElement>(`header details[open]`)
      // A dialog over the menu, such as the search, keeps its own Escape.
      if (!menu || (event.target as Element).closest(`dialog`)) return
      menu.open = false
      menu.querySelector(`summary`)!.focus()
    }
    // Focus or a press outside the menu closes it, or the focused link could lie under it.
    const leave = (event: Event) => {
      if ((event.target as Element).closest(`header details, dialog`)) return
      document.querySelector(`header details[open]`)?.removeAttribute(`open`)
    }
    const off = new AbortController()
    document.addEventListener(`keydown`, close, off)
    document.addEventListener(`focusin`, leave, off)
    document.addEventListener(`click`, leave, off)
    return () => off.abort()
  }, [])
  return null
}
