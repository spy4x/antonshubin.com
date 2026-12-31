import { type Tool, tool, type ToolRow, toolRows } from "../../../lib/tools.ts"

/**
 * The `/tools` hub's arrangement (#456), set by hand: the owner's choice of
 * what is most impressive, not registry order. The spotlight first, then the
 * sections in page order, then the archive. `test/tools/hub.test.ts` fails
 * when a tool in `lib/tools.ts` is in none of them, so a new tool cannot be
 * forgotten; a tool that changes status moves here by an edit.
 */
export interface HubSection {
  id: string
  title: string
  entries: (Tool | ToolRow)[]
}

/** The tool the page opens on: whatever is being launched. */
export const SPOTLIGHT = "seed"

export const SECTIONS: HubSection[] = [
  {
    id: "products",
    title: "Products",
    entries: ["pursekin", "issuemill"].map(tool),
  },
  {
    id: "self-hosted",
    title: "Self-hosted tools",
    entries: ["caldav-mcp", "mig", "rostok", "oko", "caldav-tasks-web", "zond"]
      .map(tool),
  },
  {
    id: "libraries",
    title: "Libraries",
    entries: ["ts-libs", "preact-components"].map(tool),
  },
  {
    id: "clis",
    title: "Small CLIs",
    entries: toolRows,
  },
  {
    id: "workflow",
    title: "Workflow",
    entries: [tool("dotfiles")],
  },
]

/** Behind the closed "Archived" disclosure at the end. */
export const ARCHIVE = ["air-quality-sensor", "toread-today"]

/** The same entries in page order for the structured list. */
export const hubOrder = [
  tool(SPOTLIGHT),
  ...SECTIONS.flatMap((s) => s.entries),
  ...ARCHIVE.map(tool),
]
