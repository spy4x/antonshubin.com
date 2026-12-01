import { assertEquals } from "jsr:@std/assert@^1.0.0"
import {
  type DenoInfo,
  newestCommitDate,
  output,
  ownSources,
  routeModule,
} from "./sitemap-lastmod.ts"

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
  const dir = await Deno.makeTempDir()
  try {
    // Commit dates go in the commit command itself: `output` keeps the env.
    const git = (args: string[]) =>
      output("git", [
        "-c",
        "user.name=t",
        "-c",
        "user.email=t@example.com",
        "-c",
        "commit.gpgsign=false",
        "-c",
        "core.hooksPath=/dev/null",
        ...args,
      ], dir)
    await git(["init", "-q"])
    for (
      const [file, date] of [
        ["a.ts", "2026-01-02"],
        ["b.ts", "2026-03-04"],
        ["c.ts", "2026-05-06"],
      ]
    ) {
      await Deno.writeTextFile(`${dir}/${file}`, file)
      await git(["add", file])
      // --date sets the author date; the committer date is what %cs reads.
      Deno.env.set("GIT_COMMITTER_DATE", `${date}T12:00:00Z`)
      await git(["commit", "-q", "-m", file, `--date=${date}T12:00:00Z`])
    }
    Deno.env.delete("GIT_COMMITTER_DATE")
    assertEquals(await newestCommitDate(["a.ts", "b.ts"], dir), "2026-03-04")
    assertEquals(await newestCommitDate(["a.ts"], dir), "2026-01-02")
    assertEquals(await newestCommitDate(["missing.ts"], dir), undefined)
  } finally {
    Deno.env.delete("GIT_COMMITTER_DATE")
    await Deno.remove(dir, { recursive: true })
  }
})
