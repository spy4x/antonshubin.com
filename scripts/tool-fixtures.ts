/**
 * Copies the upstream files the /tools pages quote into `test/fixtures/<repo>/
 * <ref>/<path>.txt` (#832), so the drift guards in `test/tools/` run offline.
 * The ref is in the path: bumping a version without a new pull makes the test
 * fail on a missing file. Run it after bumping one:
 *
 *   deno task pull:tool-fixtures
 *
 * Idempotent: the same refs write the same bytes. Any answer outside 2xx stops
 * the run with the URL before a file is written. `.txt` keeps `deno fmt` away.
 */
import { tool } from "../lib/tools.ts"
import { CONFIG_VERSION } from "../components/tools/caldav-mcp/data.ts"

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
  { repo: `caldav-mcp`, ref: mcpVersion, path: `tools/calendars.ts` },
  { repo: `seed`, ref: SEED_MAIN, path: `deno.jsonc` },
  { repo: `mig`, ref: MIG_MAIN, path: `deno.json` },
]

/** Where `fixture`'s copy lives, relative to the repository root. */
export function fixturePath({ repo, ref, path }: ToolFixture): string {
  return `test/fixtures/${repo}/${ref}/${path}.txt`
}

if (import.meta.main) {
  const files = await Promise.all(FIXTURES.map(async (f) => {
    const url =
      `https://raw.githubusercontent.com/spy4x/${f.repo}/${f.ref}/${f.path}`
    const res = await fetch(url)
    if (!res.ok) {
      await res.body?.cancel()
      throw new Error(`${url} answered ${res.status}`)
    }
    return {
      target: fixturePath(f),
      bytes: new Uint8Array(await res.arrayBuffer()),
    }
  }))
  for (const { target, bytes } of files) {
    await Deno.mkdir(target.slice(0, target.lastIndexOf(`/`)), {
      recursive: true,
    })
    await Deno.writeFile(target, bytes)
  }
}
