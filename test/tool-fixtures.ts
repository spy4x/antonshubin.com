import { fixturePath, FIXTURES } from "../scripts/tool-fixtures.ts"

/**
 * The text of `path` in `repo`, as `deno task pull:tool-fixtures` copied it.
 * Throws when the list has no such file or its copy is missing, never skips.
 */
export function readFixture(repo: string, path: string): Promise<string> {
  const f = FIXTURES.find((x) => x.repo === repo && x.path === path)
  if (!f) throw new Error(`scripts/tool-fixtures.ts has no ${repo}/${path}`)
  return Deno.readTextFile(new URL(`../${fixturePath(f)}`, import.meta.url))
}
