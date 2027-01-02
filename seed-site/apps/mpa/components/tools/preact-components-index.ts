import data from "./preact-components-index.json" with { type: "json" }

/** One component the search on /tools/preact-components finds. */
export interface PaletteComponent {
  /** The export's name. */
  name: string
  /** The import specifier, `@spy4x/preact-ui` and so on. */
  from: string
  /** The library's one-line summary of it, as plain text. */
  line: string
  /** The live guide's card for it, a hash route, when the guide has one. */
  guide?: string
}

/** The library version this list was read from. */
export const PALETTE_VERSION: string = data.version

/** Every component in the index, icons apart, in llms.txt order. */
export const PALETTE_COMPONENTS: readonly PaletteComponent[] = data.components
