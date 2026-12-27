import { defineConfig, type Plugin, type UserConfig } from "vite"
import { fresh } from "@fresh/plugin-vite"
import tailwindcss from "@tailwindcss/vite"
import { PRESET_CSS } from "@spy4x/preact-theme"
import { imageVersionMap } from "./scripts/image-version-map.ts"

/** The stylesheets that take the preset: the site's, and the palette demo's (#522). */
const STYLESHEETS = ["/assets/styles.css", "/assets/palette-demo.css"]
const PRESET_IMPORT = `@import "@spy4x/preact-theme/preset.css";`

/**
 * The `#region` blocks of the preset the site takes. "Colour atoms" holds
 * every colour, focus and selection utility the components used here read;
 * "Spacing" the safe-area paddings the rail reads (`pl-safe`, `pb-safe`); "Surfaces" the
 * library `Card`'s `pc-card` (the tool showcase, #448). Add a region
 * (Typography, Buttons, Forms, ...) when a component that needs it is
 * adopted.
 */
const PRESET_REGIONS = [
  "Colour atoms",
  "Spacing",
  "Surfaces",
  "Forms",
  "Data display",
]

/** One `#region` block of the preset's text, or a thrown error naming it. */
function presetRegion(css: string, name: string): string {
  const start = `/* #region ${name} */`
  const end = `/* #endregion ${name} */`
  const from = css.indexOf(start)
  const to = css.indexOf(end)
  if (from === -1 || to < from) {
    throw new Error(`@spy4x/preact-theme's preset has no "${name}" region`)
  }
  return css.slice(from, to + end.length)
}

/**
 * Splices the needed regions of `@spy4x/preact-theme`'s `preset.css` into
 * `assets/styles.css` before Tailwind compiles it. JSR cannot export a CSS
 * file, so the package exports its text instead.
 *
 * Not the package's own `preactThemeCss()` plugin: that one also requires
 * `tokens.css`, whose defaults this site maps over anyway (see the `:root`
 * block in `assets/styles.css`), and appends every component's classes
 * (`COMPONENT_CLASSES`), which more than doubled the stylesheet.
 * `assets/styles.css` lists, in its own `@source inline(...)`, only the
 * classes of the components the site uses.
 *
 * Only `PRESET_REGIONS` go in: the other regions define utilities the site
 * already names for itself (`font-heading` from its `@theme`, `page-layout`
 * in a code comment, which Tailwind scans too), and the head of the file holds the `.theme-base`
 * document rules. The text goes in as `@media reference`,
 * Tailwind's form of `@import "…" reference`, so nothing in it is emitted
 * unless a class asks for it.
 */
function preactPreset(): Plugin {
  const preset = PRESET_REGIONS.map((name) => presetRegion(PRESET_CSS, name))
    .join("\n")
  return {
    name: "preact-preset",
    enforce: "pre",
    transform(code, id) {
      const file = id.split("?")[0]
      const sheet = STYLESHEETS.find((name) => file.endsWith(name))
      if (!sheet) return
      if (!code.includes(PRESET_IMPORT)) {
        throw new Error(`${sheet} must contain ${PRESET_IMPORT}`)
      }
      return code.replace(
        PRESET_IMPORT,
        () => `@media reference {\n${preset}\n}`,
      )
    },
  }
}

export default defineConfig(async ({ command }): Promise<UserConfig> => ({
  plugins: [fresh(), preactPreset(), tailwindcss()],
  // Read only by main.ts, so no client chunk holds it. A dev server has none:
  // a picture replaced while it runs must not stay cached under its old `v`.
  define: command === "build"
    ? {
      __IMAGE_VERSIONS__: JSON.stringify(
        await imageVersionMap("static/img", "/img"),
      ),
    }
    : {},
  environments: {
    client: {
      build: {
        rollupOptions: {
          // Site search (#485) is an entry beside Fresh's islands, so they
          // share one Preact, under a fixed name the server can write:
          // `asset()` adds the build id that versions it.
          input: { "search-mount": "./components/search-mount.tsx" },
          output: {
            entryFileNames: (chunk) =>
              chunk.name === "search-mount"
                ? "assets/search-mount.js"
                : "assets/[name]-[hash].js",
          },
        },
      },
    },
  },
}))
