import { IconCode } from "@spy4x/preact-icons"

/** The name of the website, as every page names it. */
export const SITE_NAME = `Anton Shubin`

/** The website's icon, drawn beside `SITE_NAME` in every brand mark of the website. */
export const SITE_ICON = IconCode

/**
 * Where the source lives: the "View on GitHub" links and the footer point here.
 */
export const REPOSITORY_URL = `https://github.com/spy4x/antonshubin.com`

/**
 * The website's way into the app: every "try" button opens the app's `/try`, which starts
 * a guest account with one click. `label` is the button, a key of the `site` catalog
 * (`i18n/site`). A product built on Seed without the public demo says `Try it now` there.
 */
export const TRY_ENTRY = {
  label: `TryEntry.label`,
} as const

/** The author's own site: the person behind the website in JSON-LD and the "who builds it" links. */
export const AUTHOR_URL = `https://antonshubin.com`

/** An address of the app as the pictures' browser frames show it, the same in every language. */
export function appAddress(path: string): string {
  return `antonshubin.com${path}`
}
