/**
 * Copies the upstream files the /tools pages quote into `test/fixtures/<repo>/
 * <ref>/<path>.txt` (#832), so the drift guards in `test/tools/` run offline.
 * The ref is in the path: bumping a version without a new pull makes the test
 * fail on a missing file. Run it after bumping one:
 *
 *   deno task pull:tool-fixtures
 *
 * Idempotent: the same refs write the same bytes. Any answer outside 2xx stops
 * the run with the URL before a file is written or deleted. Copies the list no
 * longer names are deleted. `.txt` keeps `deno fmt` away.
 */
import { tool } from "../lib/tools.ts"
import { CONFIG_VERSION } from "../components/tools/caldav-mcp/data.ts"
import { pullFixtures } from "./pull-fixtures.ts"

/** One upstream file of a spy4x repository, at a tag or a commit. */
export interface ToolFixture {
  repo: string
  ref: string
  path: string
}

// The ts-libs page links these two on `main`; the commits are bumped by hand.
const SEED_MAIN = "75985b168beef2facf2211294bee650ae4b3b66e"
const MIG_MAIN = "849630f68cb8e4d229893bd5ce862733f7cdd8fc"

const migVersion = tool("mig").registry!.version
const tasksVersion = tool("caldav-tasks-web").registry!.version
const mcpVersion = `v${CONFIG_VERSION}`

export const FIXTURES: ToolFixture[] = [
  { repo: `mig`, ref: migVersion, path: `README.md` },
  {
    repo: `caldav-tasks-web`,
    ref: tasksVersion,
    path: `libs/tasks/fixtures/tasksorg.ts`,
  },
  { repo: `caldav-mcp`, ref: mcpVersion, path: `tools/todos.ts` },
  { repo: `caldav-mcp`, ref: mcpVersion, path: `tools/events.ts` },
  { repo: `caldav-mcp`, ref: mcpVersion, path: `tools/delete.ts` },
  { repo: `caldav-mcp`, ref: mcpVersion, path: `tools/calendars.ts` },
  { repo: `seed`, ref: SEED_MAIN, path: `deno.jsonc` },
  { repo: `seed`, ref: SEED_MAIN, path: `README.md` },
  { repo: `mig`, ref: MIG_MAIN, path: `deno.json` },
]

/** Where `fixture`'s copy lives, relative to the repository root. */
export function fixturePath({ repo, ref, path }: ToolFixture): string {
  return `test/fixtures/${repo}/${ref}/${path}.txt`
}

/** Pulls every fixture; prunes only the repo folders, never `rostok/`. */
export function pull(fetch?: typeof globalThis.fetch, dir?: string) {
  return pullFixtures({
    files: FIXTURES.map((f) => ({
      url:
        `https://raw.githubusercontent.com/spy4x/${f.repo}/${f.ref}/${f.path}`,
      target: fixturePath(f),
    })),
    roots: [...new Set(FIXTURES.map((f) => `test/fixtures/${f.repo}`))],
    fetch,
    dir,
  })
}

if (import.meta.main) await pull()
