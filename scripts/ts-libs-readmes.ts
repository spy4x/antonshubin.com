/**
 * Copies the ts-libs READMEs that `test/tools/ts-libs.test.ts` checks the
 * /tools/ts-libs page against into `test/fixtures/ts-libs/`, at `TS_LIBS_TAG`,
 * and writes that tag to its `TAG.txt` file (#510), so the test runs offline.
 * Run it after bumping `TS_LIBS_TAG`:
 *
 *   deno task pull:ts-libs-readmes
 *
 * Idempotent: the same tag writes the same bytes. Any answer outside 2xx
 * stops the run with the URL before a file is written.
 */
import { TS_LIBS_TAG, tsLibsPackages } from "../lib/ts-libs.ts"

const dir = `test/fixtures/ts-libs`
const paths = [`README.md`, ...tsLibsPackages.map((p) => `${p.name}/README.md`)]

const files = await Promise.all(paths.map(async (path) => {
  const url =
    `https://raw.githubusercontent.com/spy4x/ts-libs/${TS_LIBS_TAG}/${path}`
  const res = await fetch(url)
  if (!res.ok) {
    await res.body?.cancel()
    throw new Error(`${url} answered ${res.status}`)
  }
  return { path, bytes: new Uint8Array(await res.arrayBuffer()) }
}))
for (const { path, bytes } of files) {
  const target = `${dir}/${path}.txt`
  await Deno.mkdir(target.slice(0, target.lastIndexOf(`/`)), {
    recursive: true,
  })
  await Deno.writeFile(target, bytes)
}
await Deno.writeTextFile(`${dir}/TAG.txt`, `${TS_LIBS_TAG}\n`)
