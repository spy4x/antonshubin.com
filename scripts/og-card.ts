/**
 * The HTML of a 1200×630 link-preview card (`scripts/og-images.ts` renders it)
 * and the site's fonts embedded in it. Kept apart from the renderer so a test
 * can import it without loading Playwright.
 */

import { ACCENT, INK } from "../lib/brand-colors.ts"

export { ACCENT }

export const WIDTH = 1200
export const HEIGHT = 630

// Colors match the coming visual system (#214): Ink background, Parchment
// title text, a muted secondary, the orange accent used only as a small bar.
export const BG = INK
export const TITLE_COLOR = "#efebe2"
export const SUB_COLOR = "#bcb7af"

const FONT_DIR = new URL("../assets/fonts/", import.meta.url)

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
}

export async function fontFace(
  family: string,
  file: string,
  weight: number,
  style = "normal",
  unicodeRange?: string,
): Promise<string> {
  const data = await Deno.readFile(new URL(file, FONT_DIR))
  const range = unicodeRange ? ` unicode-range: ${unicodeRange};` : ""
  return `@font-face { font-family: "${family}"; font-weight: ${weight}; font-style: ${style};
    src: url(data:font/woff2;base64,${data.toBase64()}) format("woff2");${range} }`
}

// The `unicode-range` values of `assets/styles.css`, so each glyph comes from
// the same file as on the site.
const LATIN_RANGE =
  "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD"
const CYRILLIC_RANGE = "U+0301, U+0400-045F, U+0490-0491, U+04B0-04B1, U+2116"

/** The site's title and body faces, Latin and Cyrillic, embedded for a card. */
export async function ogFonts(): Promise<string> {
  return (await Promise.all([
    fontFace(
      "Literata",
      "literata-latin-600-normal.woff2",
      600,
      "normal",
      LATIN_RANGE,
    ),
    fontFace(
      "Literata",
      "literata-cyrillic-600-normal.woff2",
      600,
      "normal",
      CYRILLIC_RANGE,
    ),
    fontFace(
      "Geist",
      "geist-latin-400-normal.woff2",
      400,
      "normal",
      LATIN_RANGE,
    ),
    fontFace(
      "Geist",
      "geist-cyrillic-400-normal.woff2",
      400,
      "normal",
      CYRILLIC_RANGE,
    ),
  ])).join("\n")
}

export function cardHtml(
  title: string,
  subtitle: string,
  fonts: string,
): string {
  return `<!doctype html>
<html><head><meta charset="utf-8"><style>
  ${fonts}
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body {
    width: ${WIDTH}px; height: ${HEIGHT}px; background: ${BG}; overflow: hidden;
  }
  body {
    display: flex; flex-direction: column; justify-content: center;
    padding: 84px;
    font-family: "Geist", sans-serif;
  }
  .bar { width: 64px; height: 6px; background: ${ACCENT}; margin-bottom: 36px; }
  h1 {
    font-family: "Literata", serif; font-weight: 600;
    color: ${TITLE_COLOR}; font-size: 58px; line-height: 1.22;
    max-width: 1020px;
  }
  p {
    color: ${SUB_COLOR}; font-size: 28px; line-height: 1.4; margin-top: 28px;
    max-width: 920px;
  }
</style></head>
<body>
  <div class="bar"></div>
  <h1>${escapeHtml(title)}</h1>
  ${subtitle ? `<p>${escapeHtml(subtitle)}</p>` : ""}
</body></html>`
}
