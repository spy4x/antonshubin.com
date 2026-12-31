import {
  assertEquals,
  assertRejects,
  assertStringIncludes,
} from "jsr:@std/assert@^1.0.0"
import { join } from "@std/path"
import { pullFixtures } from "./pull-fixtures.ts"
import { pull as pullTsLibs } from "./ts-libs-readmes.ts"
import { FIXTURES, pull as pullTools } from "./tool-fixtures.ts"

const enc = new TextEncoder()

/** Answers 200 with the URL as the body, or the given status for `bad`. */
function fakeFetch(bad = ``, status = 404): typeof fetch {
  return (input) => {
    const url = String(input)
    return Promise.resolve(
      url === bad
        ? new Response(`nope`, { status })
        : new Response(`body of ${url}`),
    )
  }
}

async function inTemp(run: (dir: string) => Promise<void>) {
  const dir = await Deno.makeTempDir()
  try {
    await run(dir)
  } finally {
    await Deno.remove(dir, { recursive: true })
  }
}

/** Every file under `dir` with its text, sorted. */
async function snapshot(dir: string, sub = ``): Promise<string[]> {
  const out: string[] = []
  for await (const e of Deno.readDir(join(dir, sub))) {
    const rel = join(sub, e.name)
    if (e.isDirectory) out.push(...await snapshot(dir, rel))
    else out.push(`${rel}=${await Deno.readTextFile(join(dir, rel))}`)
  }
  return out.sort()
}

async function put(dir: string, rel: string, text = `old`) {
  await Deno.mkdir(join(dir, rel, `..`), { recursive: true })
  await Deno.writeTextFile(join(dir, rel), text)
}

const files = [
  { url: `https://x.test/a`, target: `root/a/a.txt` },
  { url: `https://x.test/b`, target: `root/b.txt` },
  { target: `root/KEEP.txt`, bytes: enc.encode(`kept`) },
]

Deno.test(`pullFixtures writes every target with its fetched or local bytes`, () =>
  inTemp(async (dir) => {
    await pullFixtures({ files, roots: [`root`], fetch: fakeFetch(), dir })
    assertEquals(await snapshot(dir), [
      `root/KEEP.txt=kept`,
      `root/a/a.txt=body of https://x.test/a`,
      `root/b.txt=body of https://x.test/b`,
    ])
  }))

Deno.test(`pullFixtures writes and deletes nothing after a non-2xx answer`, () =>
  inTemp(async (dir) => {
    await put(dir, `root/stale.txt`)
    const error = await assertRejects(() =>
      pullFixtures({
        files,
        roots: [`root`],
        fetch: fakeFetch(`https://x.test/b`, 404),
        dir,
      })
    )
    assertStringIncludes(String(error), `https://x.test/b answered 404`)
    assertEquals(await snapshot(dir), [`root/stale.txt=old`])
  }))

Deno.test(`pullFixtures leaves the same files on a rerun`, () =>
  inTemp(async (dir) => {
    const run = () =>
      pullFixtures({ files, roots: [`root`], fetch: fakeFetch(), dir })
    await run()
    const first = await snapshot(dir)
    await run()
    assertEquals(await snapshot(dir), first)
  }))

Deno.test(`pullFixtures deletes a stale copy and its emptied folder`, () =>
  inTemp(async (dir) => {
    await put(dir, `root/old-ref/x.txt`)
    await put(dir, `root/a/old.txt`)
    await pullFixtures({ files, roots: [`root`], fetch: fakeFetch(), dir })
    assertEquals((await snapshot(dir)).length, 3)
    assertEquals(
      (await Array.fromAsync(Deno.readDir(join(dir, `root`)))).map((e) =>
        e.name
      ).sort(),
      [`KEEP.txt`, `a`, `b.txt`],
    )
  }))

Deno.test(`pullFixtures leaves files outside every root alone`, () =>
  inTemp(async (dir) => {
    await put(dir, `other/1.0.0/list.txt`)
    await pullFixtures({ files, roots: [`root`], fetch: fakeFetch(), dir })
    assertEquals(
      (await snapshot(dir)).includes(`other/1.0.0/list.txt=old`),
      true,
    )
  }))

Deno.test(`pullFixtures accepts no files and a root missing on disk`, () =>
  inTemp(async (dir) => {
    await pullFixtures({
      files: [],
      roots: [`nowhere`],
      fetch: fakeFetch(),
      dir,
    })
    assertEquals(await snapshot(dir), [])
  }))

Deno.test(`ts-libs pull writes nothing after a 404 and prunes dropped packages`, () =>
  inTemp(async (dir) => {
    await put(dir, `test/fixtures/ts-libs/gone-pkg/README.md.txt`)
    await assertRejects(
      () =>
        pullTsLibs(
          (input) =>
            Promise.resolve(
              new Response(`x`, {
                status: String(input).endsWith(`/README.md`) ? 404 : 200,
              }),
            ),
          dir,
        ),
      Error,
      `answered 404`,
    )
    assertEquals(await snapshot(dir), [
      `test/fixtures/ts-libs/gone-pkg/README.md.txt=old`,
    ])
    await assertRejects(
      () => pullTsLibs(fakeFetch(), dir),
      Error,
      "No TypeScript example",
    )
    await pullTsLibs(
      () =>
        Promise.resolve(
          new Response("prose\n * ```ts ignore\n * ok()\n * ```\n"),
        ),
      dir,
    )
    assertEquals(
      await Deno.readTextFile(
        join(dir, "test/fixtures/ts-libs/validation/example.txt"),
      ),
      "```ts ignore\nok()\n```\n",
    )
    const names = (await snapshot(dir)).map((l) => l.split(`=`)[0])
    assertEquals(names.some((n) => n.includes(`gone-pkg`)), false)
    assertEquals(names.includes(`test/fixtures/ts-libs/TAG.txt`), true)
    assertEquals(names.includes(`test/fixtures/ts-libs/README.md.txt`), true)
  }))

Deno.test(`tool-fixtures pull writes nothing after a 404, prunes old refs, spares rostok`, () =>
  inTemp(async (dir) => {
    await put(dir, `test/fixtures/mig/v0.0.1/README.md.txt`)
    await put(dir, `test/fixtures/rostok/1.0.0/stack-list.json.txt`)
    const before = await snapshot(dir)
    await assertRejects(
      () =>
        pullTools(
          fakeFetch(
            `https://raw.githubusercontent.com/spy4x/${FIXTURES[0].repo}/${
              FIXTURES[0].ref
            }/${FIXTURES[0].path}`,
          ),
          dir,
        ),
      Error,
      `answered 404`,
    )
    assertEquals(await snapshot(dir), before)
    await pullTools(fakeFetch(), dir)
    const names = (await snapshot(dir)).map((l) => l.split(`=`)[0])
    assertEquals(names.some((n) => n.includes(`v0.0.1`)), false)
    assertEquals(
      names.includes(`test/fixtures/rostok/1.0.0/stack-list.json.txt`),
      true,
    )
    assertEquals(names.length, FIXTURES.length + 1)
  }))
