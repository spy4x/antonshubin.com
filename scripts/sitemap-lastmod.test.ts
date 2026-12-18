import { assertEquals } from "jsr:@std/assert@^1.0.0"
import {
  type DenoInfo,
  newestCommitDate,
  ownSources,
  routeModule,
  withoutGitVars,
} from "./sitemap-lastmod.ts"

Deno.test("a hook's git variables are dropped and the rest is kept", () => {
  assertEquals(
    withoutGitVars({
      GIT_DIR: "/hook/.git",
      GIT_WORK_TREE: "/hook",
      GIT_INDEX_FILE: "/hook/.git/index",
      HOME: "/home/me",
    }),
    { HOME: "/home/me" },
  )
})

const ROOT = "file:///repo/"

/** A module of the fake graph and the specifiers it imports. */
function mod(path: string, ...deps: string[]) {
  return {
    specifier: path.includes(":") ? path : `${ROOT}${path}`,
    dependencies: deps.map((d) => ({
      code: { specifier: d.includes(":") ? d : `${ROOT}${d}` },
    })),
  }
}

Deno.test("a page's own sources skip components, islands, assets and _app", () => {
  const info: DenoInfo = {
    roots: [`${ROOT}routes/catalog/%5Bslug%5D.tsx`],
    modules: [
      mod(
        "routes/catalog/%5Bslug%5D.tsx",
        "lib/catalog.ts",
        "components/Layout.tsx",
        "islands/LeadForm.tsx",
        "assets/styles.css",
        "routes/_app.tsx",
        "npm:/preact@10.29.8",
      ),
      mod("lib/catalog.ts", "lib/proof.ts"),
      mod("lib/proof.ts", "lib/catalog.ts"),
      mod("components/Layout.tsx", "lib/nav.ts"),
      mod("islands/LeadForm.tsx", "lib/lead.ts"),
      mod("routes/_app.tsx", "lib/head.ts"),
    ],
  }
  assertEquals(ownSources(info, ROOT), [
    "lib/catalog.ts",
    "lib/proof.ts",
    "routes/catalog/[slug].tsx",
  ])
})

Deno.test("a path is served by its own file, its index, or its section's [slug]", () => {
  const files = new Set([
    "routes/index.tsx",
    "routes/about.tsx",
    "routes/tools/index.tsx",
    "routes/tools/mig.tsx",
    "routes/tools/[slug].tsx",
  ])
  const exists = (f: string) => files.has(f)
  assertEquals(routeModule("/", exists), "routes/index.tsx")
  assertEquals(routeModule("/about", exists), "routes/about.tsx")
  assertEquals(routeModule("/tools", exists), "routes/tools/index.tsx")
  assertEquals(routeModule("/tools/mig", exists), "routes/tools/mig.tsx")
  assertEquals(routeModule("/tools/oko", exists), "routes/tools/[slug].tsx")
  assertEquals(routeModule("/nowhere", exists), undefined)
})

Deno.test("a page is dated by the newest commit that changed its sources", async () => {
  const calls: [string, string[], string][] = []
  const run = (cmd: string, args: string[], cwd: string) => {
    calls.push([cmd, args, cwd])
    return Promise.resolve("2026-03-04\n")
  }
  assertEquals(
    await newestCommitDate(["a.ts", "b.ts"], "/repo", run),
    "2026-03-04",
  )
  assertEquals(calls, [
    ["git", ["log", "-1", "--format=%cs", "--", "a.ts", "b.ts"], "/repo"],
  ])
  const none = () => Promise.resolve("\n")
  assertEquals(await newestCommitDate(["missing.ts"], "/repo", none), undefined)
})
