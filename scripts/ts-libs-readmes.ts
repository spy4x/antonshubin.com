/**
 * Copies the ts-libs README and documented examples that `test/tools/ts-libs.test.ts` checks the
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
import { TS_LIBS_TAG } from "../lib/ts-libs.ts"
import { pullFixtures } from "./pull-fixtures.ts"

const dir = `test/fixtures/ts-libs`
// Use the module docs where the package README directs readers there.
const paths = [
  "validation/mod.ts",
  "platform/universal/uuid.ts",
  "server/storage/index.ts",
  "net/url-policy.ts",
  "integrations/push-file-store.ts",
  "time/tz.ts",
  "email/mod.ts",
  "realtime/calls.ts",
  "billing/README.md",
  "caldav/README.md",
  "tasks/model.ts",
  "bank-statements/README.md",
  "search/README.md",
]

/** Pulls the READMEs and `TAG.txt` into `dir` (relative to `base`). */
export function pull(fetch?: typeof globalThis.fetch, base?: string) {
  return pullFixtures({
    files: [
      {
        url:
          `https://raw.githubusercontent.com/spy4x/ts-libs/${TS_LIBS_TAG}/README.md`,
        target: `${dir}/README.md.txt`,
      },
      ...paths.map((path) => ({
        url:
          `https://raw.githubusercontent.com/spy4x/ts-libs/${TS_LIBS_TAG}/${path}`,
        target: `${dir}/${path.split("/")[0]}/example.txt`,
      })),
      {
        target: `${dir}/TAG.txt`,
        bytes: new TextEncoder().encode(`${TS_LIBS_TAG}\n`),
      },
    ],
    roots: [dir],
    async fetch(input) {
      const response = await (fetch ?? globalThis.fetch)(input)
      if (!response.ok) return response
      const source = await response.text()
      if (String(input).endsWith(`/${TS_LIBS_TAG}/README.md`)) {
        // Quote the integrations capabilities without the provider list.
        return new Response(
          source.replace(/(integrations\) +\| )[^|\n]+?, logs,/, "$1logs,"),
        )
      }
      const blocks = source.replace(/^ \* ?/gm, "").match(
        /^```ts(?: ignore)?\n[\s\S]*?^```$/gm,
      )
      if (!blocks) throw new Error(`No TypeScript example in ${input}`)
      // Keep the alias example without the unrelated directory entry.
      const examples = blocks.join("\n\n")
      return new Response(
        (String(input).endsWith("/search/README.md")
          ? examples.replace(/^ {2}\{ label: .*detail: .*\n/gm, "").replace(
            /^index.search\(.*\.(entry|correction).*\n/gm,
            "",
          )
          : examples) + "\n",
      )
    },
    dir: base,
  })
}

if (import.meta.main) await pull()
