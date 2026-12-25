// runner.ts's retry wiring: the real runner in a child, with Lighthouse and chrome-launcher
// replaced through an import map, so no browser starts. Each fake run takes its score and CPU
// index from a list per page: the first pass's two runs, then the retry's two.
import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"

const RUNNER = new URL(`./runner.ts`, import.meta.url).href
const BASE = `http://127.0.0.1:9`

const FAKE_LIGHTHOUSE = `const PAGES = {
  "/bad": [[0.5, 100], [0.5, 200], [0.6, 300], [0.6, 400]],
  "/flaky": [[0.5, 100], [0.5, 200], [1, 300], [1, 400]],
}
const done = {}
export default function (url) {
  const path = new URL(url).pathname
  done[path] = (done[path] ?? 0) + 1
  const [score, benchmarkIndex] = PAGES[path][done[path] - 1]
  return Promise.resolve({
    lhr: {
      categories: { performance: { score } },
      environment: { benchmarkIndex },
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

/** Runs runner.ts on `paths`; `doubtful` is what it wrote to LIGHTHOUSE_DOUBTFUL_FILE. */
async function run(paths: string[], askForDoubtful = false) {
  const dir = await Deno.makeTempDir()
  try {
    const files = {
      "lighthouse.js": FAKE_LIGHTHOUSE,
      "launcher.js": FAKE_LAUNCHER,
      "import-map.json": JSON.stringify({
        imports: {
          "npm:lighthouse@12.6.1": `./lighthouse.js`,
          "npm:chrome-launcher@1.2.0": `./launcher.js`,
        },
      }),
      "config.json": JSON.stringify({
        ci: {
          collect: {
            url: [`${BASE}/bad`, `${BASE}/flaky`],
            numberOfRuns: 3,
          },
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
    const doubtfulFile = `${dir}/doubtful.json`
    const { code, stderr } = await new Deno.Command(Deno.execPath(), {
      args: [
        `run`,
        `--no-config`,
        `--no-lock`,
        `--no-remote`,
        `--no-npm`,
        `--import-map=${dir}/import-map.json`,
        `-A`,
        RUNNER,
        `${dir}/config.json`,
        `${dir}/reports`,
        BASE,
        `${dir}/profile`,
        ...paths,
      ],
      clearEnv: true,
      env: {
        CHROME_PATH: `x`,
        DENO_DIR: `${dir}/deno`,
        ...(askForDoubtful ? { LIGHTHOUSE_DOUBTFUL_FILE: doubtfulFile } : {}),
      },
      signal: AbortSignal.timeout(60_000),
    }).output()
    return {
      code,
      stderr: new TextDecoder().decode(stderr),
      doubtful: await Deno.readTextFile(doubtfulFile).then(JSON.parse).catch(
        () => undefined,
      ),
    }
  } finally {
    await Deno.remove(dir, { recursive: true })
  }
}

Deno.test(`a page below budget twice fails with both passes' scores; one that recovers does not`, async () => {
  const { code, stderr } = await run([])
  assertEquals(code, 1, stderr)
  assertEquals(
    stderr.split(`\n`).filter((l) => /^(first|retry):/.test(l)),
    [
      `first: ${BASE}/bad performance 0.5 [0.5, 0.5], budget 0.95, benchmarkIndex [100, 200]`,
      `retry: ${BASE}/bad performance 0.6 [0.6, 0.6], budget 0.95, benchmarkIndex [300, 400]`,
    ],
  )
})

Deno.test(`a page that recovers in its retry passes the run`, async () => {
  const { code, stderr } = await run([`/flaky`])
  assertEquals(code, 0, stderr)
})

Deno.test(`a failure on a busy CPU writes the doubtful file, first pass before retry`, async () => {
  const { code, stderr, doubtful } = await run([], true)
  assertEquals(code, 3, stderr)
  assert(doubtful, `no doubtful file written`)
  assertEquals(doubtful, [{
    page: `/bad`,
    scores: [0.5, 0.5, 0.6, 0.6],
    benchmarks: [100, 200, 300, 400],
    paths: [],
  }])
})
