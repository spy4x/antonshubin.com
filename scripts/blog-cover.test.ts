// blog-cover.sh run on the post's own cover.png. CI has no ImageMagick, so a
// fake `magick` on PATH logs its arguments and writes its output file, in a
// temp copy of the scripts and a post's folder. The tests run with
// --allow-run=deno, so a child deno starts bash.
import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"

const FAKE_MAGICK = `#!/usr/bin/env bash
echo "$*" >>calls.log
last="\${@: -1}"
if [ "$1" = identify ]; then
  case "$3 $4" in
  "%w "*) echo 600 ;;
  *cover.png*) echo 1000x420 ;;
  *) echo 800x600 ;;
  esac
elif [ "$last" = info: ]; then
  echo 40
else
  echo "made by: $*" >"$last"
fi
`
const RUN_BASH =
  `const { code, stdout, stderr } = await new Deno.Command("bash", {
  args: ["scripts/blog-cover.sh", ...Deno.args],
  env: { PATH: Deno.cwd() + "/bin:" + Deno.env.get("PATH") },
}).output()
await Deno.stdout.write(stdout)
await Deno.stderr.write(stderr)
Deno.exit(code)
`
const DIR = "static/img/blog/post"
const OWN = `${DIR}/cover.png`
const CAPTION = "0 0 10 10 HELLO"

/** A temp checkout holding the scripts and the post's `files`. */
async function withPost(
  files: string[],
  test: (post: {
    cover: (...args: string[]) => Promise<string>
    read: () => Promise<Record<string, string>>
    calls: () => Promise<string>
  }) => Promise<void>,
) {
  const root = await Deno.makeTempDir()
  try {
    for (const dir of ["scripts", "bin", DIR]) {
      await Deno.mkdir(`${root}/${dir}`, { recursive: true })
    }
    for (const script of ["blog-cover.sh", "blog-meme.sh"]) {
      await Deno.copyFile(
        new URL(script, import.meta.url),
        `${root}/scripts/${script}`,
      )
      await Deno.chmod(`${root}/scripts/${script}`, 0o755)
    }
    await Deno.writeTextFile(`${root}/bin/magick`, FAKE_MAGICK)
    await Deno.chmod(`${root}/bin/magick`, 0o755)
    await Deno.writeTextFile(`${root}/run.ts`, RUN_BASH)
    for (const name of files) {
      await Deno.writeTextFile(`${root}/${DIR}/${name}`, `original ${name}`)
    }
    await test({
      async cover(...args) {
        const { code, stdout, stderr } = await new Deno.Command(
          Deno.execPath(),
          {
            args: ["run", "--no-config", "--no-lock", "-A", "run.ts", ...args],
            cwd: root,
            signal: AbortSignal.timeout(60_000),
          },
        ).output()
        assertEquals(code, 0, new TextDecoder().decode(stderr))
        return new TextDecoder().decode(stdout)
      },
      async read() {
        const found: Record<string, string> = {}
        for await (const { name } of Deno.readDir(`${root}/${DIR}`)) {
          found[name] = await Deno.readTextFile(`${root}/${DIR}/${name}`)
        }
        return found
      },
      calls: () => Deno.readTextFile(`${root}/calls.log`).catch(() => ""),
    })
  } finally {
    await Deno.remove(root, { recursive: true })
  }
}

const SIBLINGS = [
  "cover.webp",
  "cover-720.webp",
  "cover-480.webp",
  "cover-full.webp",
  "cover-full-480.webp",
  "cover-zoom.webp",
  "cover-mail.jpg",
]

Deno.test("a rerun on the post's own cover changes nothing and draws nothing", async () => {
  await withPost(["cover.png", ...SIBLINGS], async (post) => {
    const before = await post.read()
    for (
      const args of [
        ["post", OWN],
        ["post", OWN],
        ["post", `./${OWN}`],
        ["post", OWN, CAPTION],
      ]
    ) {
      const out = await post.cover(...args)
      assert(out.includes("the post's own cover, nothing changed"), out)
      assertEquals(await post.read(), before)
    }
    assertEquals(await post.calls(), "")
  })
})

Deno.test("an own cover without siblings gets them and is not rewritten", async () => {
  for (const captions of [[], [CAPTION]]) {
    await withPost(["cover.png"], async (post) => {
      await post.cover("post", OWN, ...captions)
      const files = await post.read()
      assertEquals(files["cover.png"], "original cover.png")
      assertEquals(Object.keys(files).sort(), ["cover.png", ...SIBLINGS].sort())
    })
  }
})

Deno.test("another picture writes a new cover.png", async () => {
  await withPost(["cover.png", ...SIBLINGS, "photo.jpg"], async (post) => {
    await post.cover("post", `${DIR}/photo.jpg`)
    const files = await post.read()
    assert(files["cover.png"].startsWith("made by: "), files["cover.png"])
  })
})
