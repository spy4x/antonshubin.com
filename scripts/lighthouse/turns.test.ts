// turns.ts: the real script in a child, with Lighthouse and chrome-launcher replaced through an
// import map, so no browser starts. Each fake run takes its score from a list per URL.
import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"

const TURNS = new URL(`./turns.ts`, import.meta.url).href
const HERE = `http://127.0.0.1:1`
const BASE = `http://127.0.0.1:2`

const fakeLighthouse = (scores: Record<string, (number | null)[]>) =>
  `const SCORES = ${JSON.stringify(scores)}
export default function (url) {
  console.log("ran " + url)
  if (!SCORES[url]?.length) return Promise.reject(new Error("crashed on " + url))
  return Promise.resolve({
    lhr: {
      categories: { performance: { score: SCORES[url].shift() } },
      environment: { benchmarkIndex: 800 },
      audits: {},
    },
    report: ["{}", ""],
  })
}
`
const FAKE_LAUNCHER = `export function launch() {
  return Promise.resolve({ port: 1, kill() {} })
}
`

/** Runs turns.ts on the pages, each with its runs' scores here and on the base. */
async function run(
  pages: Record<string, [(number | null)[], (number | null)[]]>,
) {
  const dir = await Deno.makeTempDir()
  try {
    const scores = Object.fromEntries(
      Object.entries(pages).flatMap(([page, [here, base]]) => [
        [HERE + page, here],
        [BASE + page, base],
      ]),
    )
    const files = {
      "lighthouse.js": fakeLighthouse(scores),
      "launcher.js": FAKE_LAUNCHER,
      "import-map.json": JSON.stringify({
        imports: {
          "npm:lighthouse@12.6.1": `./lighthouse.js`,
          "npm:chrome-launcher@1.2.0": `./launcher.js`,
        },
      }),
      "changed.json": JSON.stringify(Object.keys(pages)),
      "config.json": JSON.stringify({
        ci: {
          collect: { url: [`${HERE}/a`], numberOfRuns: 3 },
          assert: {
            assertions: {
              "categories:performance": [`error`, { minScore: 0.95 }],
            },
          },
        },
      }),
    }
    for (const [name, text] of Object.entries(files)) {
      await Deno.writeTextFile(`${dir}/${name}`, text)
    }
    const { code, stdout, stderr } = await new Deno.Command(Deno.execPath(), {
      args: [
        `run`,
        `--no-config`,
        `--no-lock`,
        `--no-remote`,
        `--no-npm`,
        `--import-map=${dir}/import-map.json`,
        `-A`,
        TURNS,
        `${dir}/changed.json`,
        HERE,
        BASE,
        `${dir}/profile`,
        `${dir}/config.json`,
      ],
      clearEnv: true,
      env: { CHROME_PATH: `x`, DENO_DIR: `${dir}/deno` },
      signal: AbortSignal.timeout(60_000),
    }).output()
    const lines = new TextDecoder().decode(stdout).split(`\n`)
    return {
      code,
      stderr: new TextDecoder().decode(stderr),
      ran: lines.filter((l) => l.startsWith(`ran `)).map((l) => l.slice(4)),
      verdicts: lines.filter((l) => l.includes(` performance here `)),
    }
  } finally {
    await Deno.remove(dir, { recursive: true })
  }
}

const five = (score: number) => Array<number>(5).fill(score)

Deno.test(`a page 3 points under the base passes, logging both score lists`, async () => {
  const { code, stderr, verdicts } = await run({
    "/a": [five(0.92), five(0.95)],
  })
  assertEquals(code, 0, stderr)
  assertEquals(verdicts, [
    `/a  performance here [0.92, 0.92, 0.92, 0.92, 0.92] median 0.92, base [0.95, 0.95, 0.95, 0.95, 0.95] median 0.95: pass`,
  ])
})

Deno.test(`one slower page of several exits 3, and every page is measured and logged`, async () => {
  const { code, stderr, verdicts } = await run({
    "/a": [five(0.91), five(0.95)],
    "/b": [five(0.95), five(0.95)],
  })
  assertEquals(code, 3, stderr)
  assertEquals(verdicts.map((l) => [l.split(` `)[0], l.split(`: `)[1]]), [
    [`/a`, `FAIL`],
    [`/b`, `pass`],
  ])
})

Deno.test(`a run with no performance score exits 3`, async () => {
  const { code, stderr, verdicts } = await run({
    "/new": [five(0.99), [null, null, null, null, null]],
  })
  assertEquals(code, 3, stderr)
  assert(verdicts[0].includes(`base [null, null, null, null, null]`))
})

Deno.test(`the builds take turns at going first, five runs each`, async () => {
  const { ran, stderr } = await run({ "/a": [five(1), five(1)] })
  assertEquals(
    ran,
    [...`hbbhhbbhhb`].map((s) => `${s === `h` ? HERE : BASE}/a`),
    stderr,
  )
})

Deno.test(`a run that crashes exits neither as a pass nor as a slower page`, async () => {
  const { code, stderr } = await run({ "/a": [five(1), [1]] })
  assertEquals(code, 1, stderr)
  assert(stderr.includes(`crashed on`), stderr)
})
