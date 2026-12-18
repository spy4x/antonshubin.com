import { assertEquals } from "jsr:@std/assert@^1.0.0"
import { ACCENT, INK } from "./brand-colors.ts"

const STYLES = new URL("../assets/styles.css", import.meta.url)

/** The value of a `--color-<name>` token in `assets/styles.css`, or undefined. */
function themeColor(css: string, name: string): string | undefined {
  return css.match(new RegExp(`--color-${name}:\\s*(#[0-9a-fA-F]{3,8})\\s*;`))
    ?.[1]
}

Deno.test("ACCENT and INK match @theme's --color-accent and --color-ink (#825)", async () => {
  const css = await Deno.readTextFile(STYLES)
  assertEquals(
    [themeColor(css, "accent"), themeColor(css, "ink")],
    [ACCENT, INK],
  )
})
