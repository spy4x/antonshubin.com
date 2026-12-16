/**
 * Copies the ts-libs READMEs that `test/tools/ts-libs.test.ts` checks the
 * /tools/ts-libs page against into `test/fixtures/ts-libs/`, at `TS_LIBS_TAG`,
 * and writes that tag to its `TAG.txt` file (#510), so the test runs offline.
 * Run it after bumping `TS_LIBS_TAG`:
 *
 *   deno task pull:ts-libs-readmes
 *
 * Idempotent: the same tag writes the same bytes. Any answer outside 2xx
 * stops the run with the URL before a file is written or deleted. Copies the
 * list no longer names are deleted.
 */
import { TS_LIBS_TAG, tsLibsPackages } from "../lib/ts-libs.ts"
import { pullFixtures } from "./pull-fixtures.ts"

const dir = `test/fixtures/ts-libs`
const paths = [`README.md`, ...tsLibsPackages.map((p) => `${p.name}/README.md`)]

/** Pulls the READMEs and `TAG.txt` into `dir` (relative to `base`). */
export function pull(fetch?: typeof globalThis.fetch, base?: string) {
  return pullFixtures({
    files: [
      ...paths.map((path) => ({
        url:
          `https://raw.githubusercontent.com/spy4x/ts-libs/${TS_LIBS_TAG}/${path}`,
        target: `${dir}/${path}.txt`,
      })),
      {
        target: `${dir}/TAG.txt`,
        bytes: new TextEncoder().encode(`${TS_LIBS_TAG}\n`),
      },
    ],
    roots: [dir],
    fetch,
    dir: base,
  })
}

if (import.meta.main) await pull()
