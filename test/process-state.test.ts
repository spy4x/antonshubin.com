// CI runs the unit test files two at a time in one process
// (`deno test --parallel`, DENO_JOBS=2, #725). Each file gets its own
// globals, but the environment and the working directory belong to the
// process, so a file that changes them changes them for the file beside it
// too (#726). A unit test passes env to a spawned server through
// `startSite({ env })` and hands config to the function under test instead.
// The check reads each unit test file and every local module it imports,
// transitively, and fails a graph that reaches Playwright (#764). The browser
// tests are left out: `scripts/browser-shard.ts` runs them in
// their own process, one file after another.
import { assertEquals } from "jsr:@std/assert@^1.0.0"
import { dirname, fromFileUrl, join, relative } from "@std/path"

const ROOT = fromFileUrl(new URL("../", import.meta.url))
const SKIP_DIRS = new Set([
  "node_modules",
  "_fresh",
  "static",
  "content",
  "seed-site",
])
const DIRECT = /\bDeno\.(?:env\.(?:set|delete)|chdir)\b/
const BRACKET = /\bDeno\s*\[\s*["'`](?:env|chdir)["'`]\s*\]/
const DESTRUCTURED = /\{[^}]*\b(?:set|delete)\b[^}]*\}\s*=\s*Deno\.env\b(?!\.)/
const ENV_BRACKET_WRITE = /\bDeno\.env\s*\[\s*["'`](?:set|delete)["'`]\s*\]/
const ENV_BINDING =
  /\b(\w+)\s*(?::[^=,)]+)?=\s*(?:globalThis\.)?Deno\.env\b(?!\.)/g
const DENO_DESTRUCTURED = /\{([^}]*)\}\s*=\s*(?:globalThis\.)?Deno\b(?!\.)/
const BLOCK_COMMENT = /\/\*.*?(?:\*\/|$)/g
const LINE_COMMENT = /(?:^|\s)\/\/.*|^\s*\*.*/
const CODE_FILE = /\.(?:tsx?|jsx?|mjs)$/
const IMPORT_SPECIFIER = /\b(?:from|import)\s*\(?\s*["'`]([^"'`$]+)["'`]/g
const PLAYWRIGHT = /^(?:playwright(?:[/@]|$)|npm:playwright)/
const BROWSER_HELPERS = new Set(["test/browser.ts", "test/work/browser.ts"])

/**
 * The 1-based line numbers of `source` that change the process env or cwd:
 * a direct `Deno.env.set`/`delete`/`chdir`, a bracket access to `env` or
 * `chdir`, a bracket `set` or `delete` on `Deno.env`, `set` or `delete`
 * destructured out of `Deno.env`, `env` or `chdir` destructured out of `Deno`,
 * and a write through a name bound to `Deno.env` or `globalThis.Deno.env`
 * anywhere in the same file. Comment text is skipped.
 */
export function processStateLines(source: string): number[] {
  const lines = source.split("\n").map(stripComment)
  const names = new Set(
    [...lines.join("\n").matchAll(ENV_BINDING)].map((m) => m[1]),
  )
  const chdir = new Set<number>()
  lines.forEach((line, i) => {
    for (const member of DENO_DESTRUCTURED.exec(line)?.[1].split(",") ?? []) {
      const [, key, alias] = /^\s*(\w+)\s*(?::\s*(\w+))?/.exec(member) ?? []
      if (key === "env") names.add(alias ?? key)
      if (key === "chdir") chdir.add(i)
    }
  })
  const write = names.size
    ? new RegExp(`\\b(?:${[...names].join("|")})\\.(?:set|delete)\\s*\\(`)
    : undefined
  return lines.flatMap((line, i) =>
    DIRECT.test(line) || BRACKET.test(line) || ENV_BRACKET_WRITE.test(line) ||
      DESTRUCTURED.test(line) || chdir.has(i) || write?.test(line)
      ? [i + 1]
      : []
  )
}

/** `line` without its block comments and its `//` or `*` comment text. */
function stripComment(line: string): string {
  return line.replace(BLOCK_COMMENT, "").replace(LINE_COMMENT, "")
}

/** What a unit test's import graph holds that the parallel run cannot take. */
export interface GraphReport {
  /** `path:line` of each process-state change, in the order files were met. */
  stateLines: string[]
  /** Each chain from the test to Playwright, as `a -> b -> playwright`. */
  chains: string[]
  /** Each local specifier that names no file, as `file imports specifier`. */
  unresolved: string[]
}

/**
 * Scans `entry` and every local module it imports, transitively (relative
 * specifiers and `@/` for `root`; other extensions and packages are not
 * followed). `read` returns a file's text, or `undefined` when it is missing.
 */
export async function scanGraph(
  entry: string,
  root: string,
  read: (path: string) => Promise<string | undefined>,
): Promise<GraphReport> {
  const report: GraphReport = { stateLines: [], chains: [], unresolved: [] }
  const parent = new Map<string, string | undefined>([[entry, undefined]])
  const chain = (path: string, last?: string) => {
    const names = last ? [last] : []
    for (let p: string | undefined = path; p; p = parent.get(p)) {
      names.unshift(relative(root, p))
    }
    return names.join(" -> ")
  }
  for (const file of parent.keys()) {
    const source = await read(file) ?? ""
    const rel = relative(root, file)
    report.stateLines.push(
      ...processStateLines(source).map((line) => `${rel}:${line}`),
    )
    if (BROWSER_HELPERS.has(rel)) report.chains.push(chain(file))
    const code = source.split("\n").map(stripComment).join("\n")
    for (const [, specifier] of code.matchAll(IMPORT_SPECIFIER)) {
      if (PLAYWRIGHT.test(specifier)) {
        report.chains.push(chain(file, specifier))
        continue
      }
      const local = specifier.startsWith("@/")
        ? join(root, specifier.slice(2))
        : /^\.\.?\//.test(specifier)
        ? join(dirname(file), specifier)
        : undefined
      if (!local || !CODE_FILE.test(local)) continue
      if (await read(local) === undefined) {
        report.unresolved.push(`${rel} imports ${specifier}`)
      } else if (!parent.has(local)) parent.set(local, file)
    }
  }
  return report
}

/** Every unit test file under `dir`, browser tests and dot folders left out. */
async function unitTestFiles(dir: string): Promise<string[]> {
  const files: string[] = []
  for await (const entry of Deno.readDir(dir)) {
    const path = join(dir, entry.name)
    if (entry.isDirectory) {
      if (!entry.name.startsWith(".") && !SKIP_DIRS.has(entry.name)) {
        files.push(...await unitTestFiles(path))
      }
    } else if (
      /\.test\.tsx?$/.test(entry.name) &&
      !/\.browser\.test\.tsx?$/.test(entry.name)
    ) {
      files.push(path)
    }
  }
  return files
}

// Built from parts, so this file does not trip its own check.
const D = "Deno"
const IMPORT = "import"
const FROM = "from"

const LINE_ROWS: [name: string, source: string[], flagged: number[]][] = [
  ["an env write", [`${D}.env.set("A", "1")`], [1]],
  ["an env delete", [`${D}.env.delete("A")`], [1]],
  ["a chdir call", [`${D}.chdir("/tmp")`], [1]],
  ["a double-quoted bracket access", [`${D}["chdir"]("/")`], [1]],
  ["a single-quoted bracket access", [`${D}['env'].set("A", "1")`], [1]],
  ["a backtick bracket access with spaces", [`${D}[ \`env\` ]`], [1]],
  ["a chdir that is not called", [`const cd = ${D}.chdir`], [1]],
  [
    "a write through a name bound to the env",
    [`const env = ${D}.env`, `env.set("A", "1")`],
    [2],
  ],
  [
    "a delete through a default parameter bound to the env",
    [`function f(env: EnvReader = ${D}.env) {`, `  env.delete("A")`, "}"],
    [2],
  ],
  [
    "a bound name that is only read",
    [`const env = ${D}.env`, `env.get("A")`],
    [],
  ],
  ["a set destructured out of the env", [`const { set } = ${D}.env`], [1]],
  [
    "a delete destructured out of the env",
    [`const { get, delete: del } = ${D}.env`],
    [1],
  ],
  [
    "env reads",
    [`${D}.env.get("A")`, `${D}.env.has("A")`, `${D}.env.toObject()`],
    [],
  ],
  [
    "a chdir destructured out of Deno",
    [`const { chdir } = ${D}`, `chdir("/")`],
    [1],
  ],
  [
    "a write through an env destructured out of Deno",
    [`const { env } = ${D}`, `env.set("A", "1")`],
    [2],
  ],
  [
    "a write through an env renamed while destructured out of Deno",
    [`const { env: e } = ${D}`, `e.set("A", "1")`],
    [2],
  ],
  [
    "a write through a name bound to globalThis env",
    [`const e = globalThis.${D}.env`, `e.set("A", "1")`],
    [2],
  ],
  ["an env write by bracket", [`${D}.env["set"]("A", "1")`], [1]],
  ["an env delete by single-quoted bracket", [`${D}.env['delete']("A")`], [1]],
  ["a chdir after a block comment", [`/* x */ ${D}.chdir("/")`], [1]],
  ["a chdir before a line comment", [`${D}.chdir("/") // x`], [1]],
  [
    "comment lines naming all of them",
    [`// ${D}.chdir("/")`, ` * ${D}.env.set("A", "1")`, `/* ${D}["env"] */`],
    [],
  ],
]

for (const [name, source, flagged] of LINE_ROWS) {
  Deno.test(
    `the process-state check ${flagged.length ? "flags" : "ignores"} ${name}`,
    () => {
      assertEquals(processStateLines(source.join("\n")), flagged)
    },
  )
}

/** The graph scan over an in-memory tree rooted at `/r`. */
function scan(files: Record<string, string>, entry: string) {
  return scanGraph(
    `/r/${entry}`,
    "/r",
    (path) => Promise.resolve(files[path.slice(3)]),
  )
}

Deno.test("the graph scan reports a helper that writes the env, whichever way the test imports it", async () => {
  const bad = `${D}.env.set("A", "1")`
  const files = {
    "a.test.ts": [
      `${IMPORT} {`,
      `  one,`,
      `} ${FROM} "./h/one.ts"`,
      `${IMPORT} "@/h/two.ts"`,
      `export * ${FROM} "./h/three.tsx"`,
      `const four = await ${IMPORT}("./h/four.mjs")`,
      `const five = await ${IMPORT}(\`./h/five.ts\`)`,
    ].join("\n"),
    "h/one.ts": `${IMPORT} { x } ${FROM} "./deep/x.ts"`,
    "h/deep/x.ts": `\n${bad}`,
    "h/two.ts": bad,
    "h/three.tsx": bad,
    "h/four.mjs": bad,
    "h/five.ts": bad,
  }
  const report = await scan(files, "a.test.ts")
  assertEquals(report.stateLines, [
    "h/two.ts:1",
    "h/three.tsx:1",
    "h/four.mjs:1",
    "h/five.ts:1",
    "h/deep/x.ts:2",
  ])
})

Deno.test("the graph scan follows cycles once, skips other extensions and packages, and leaves unimported files out", async () => {
  const files = {
    "a.test.ts": [
      `${IMPORT} "./b.ts"`,
      `${IMPORT} data ${FROM} "./data.json" with { type: "json" }`,
      `${IMPORT} { x } ${FROM} "jsr:@std/path"`,
      `${IMPORT} { y } ${FROM} "@spy4x/platform"`,
    ].join("\n"),
    "b.ts": `${IMPORT} "./a.test.ts"`,
    "child.ts": `${D}.chdir("/")`,
  }
  assertEquals(await scan(files, "a.test.ts"), {
    stateLines: [],
    chains: [],
    unresolved: [],
  })
})

Deno.test("the graph scan names a local import that resolves to no file", async () => {
  const files = {
    "a.test.ts": `${IMPORT} "./h/gone.ts"`,
    "h/x.ts": "",
  }
  assertEquals((await scan(files, "a.test.ts")).unresolved, [
    `a.test.ts imports ./h/gone.ts`,
  ])
})

Deno.test("the graph scan fails a unit test that reaches Playwright, naming the chain", async () => {
  const cases: [string, Record<string, string>, string][] = [
    [
      "test/browser.ts",
      {
        "a.test.ts": `${IMPORT} "./h.ts"`,
        "h.ts": `${IMPORT} "@/test/browser.ts"`,
        "test/browser.ts": "",
      },
      "a.test.ts -> h.ts -> test/browser.ts",
    ],
    [
      "test/work/browser.ts",
      {
        "a.test.ts": `${IMPORT} "./test/work/browser.ts"`,
        "test/work/browser.ts": "",
      },
      "a.test.ts -> test/work/browser.ts",
    ],
    [
      "a type-only playwright import",
      {
        "a.test.ts": `${IMPORT} "./h.ts"`,
        "h.ts": `${IMPORT} type { Page } ${FROM} "playwright"`,
      },
      "a.test.ts -> h.ts -> playwright",
    ],
    [
      "an npm: playwright import",
      {
        "a.test.ts": `${IMPORT} { chromium } ${FROM} "npm:playwright@1.50.0"`,
      },
      "a.test.ts -> npm:playwright@1.50.0",
    ],
  ]
  for (const [name, files, chain] of cases) {
    assertEquals((await scan(files, "a.test.ts")).chains, [chain], name)
  }
})

Deno.test("no unit test file changes the process env or working directory, which the file running beside it shares", async () => {
  const files = await unitTestFiles(ROOT)
  if (files.length < 50) {
    throw new Error(`found only ${files.length} unit test files under ${ROOT}`)
  }
  const cache = new Map<string, Promise<string | undefined>>()
  const read = (path: string) => {
    let text = cache.get(path)
    if (!text) {
      text = Deno.readTextFile(path).catch((error) => {
        if (error instanceof Deno.errors.NotFound) return undefined
        throw error
      })
      cache.set(path, text)
    }
    return text
  }
  const reports = await Promise.all(files.map((f) => scanGraph(f, ROOT, read)))
  const found = (
    key: keyof GraphReport,
  ) => [...new Set(reports.flatMap((r) => r[key]))]
  assertEquals(
    found("stateLines"),
    [],
    "pass env through startSite({ env }) or a parameter",
  )
  assertEquals(found("unresolved"), [], "a local import names no file")
  assertEquals(
    found("chains"),
    [],
    "a unit test must not load Playwright, which only the browser tests may",
  )
})
