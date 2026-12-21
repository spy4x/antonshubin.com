/**
 * Writes `lib/sitemap-lastmod.json` (gitignored) for the deploy: each sitemap
 * page without a data date → the day of the newest commit that changed its
 * own sources (#495). The production image has no `.git`, so the deploy
 * computes the dates from the local checkout and rsyncs the file with the
 * source.
 *
 * A page's own sources are its route module and the `routes/` and `lib/`
 * modules it imports, transitively. Components, islands and assets are not
 * followed, and neither is `routes/_app.tsx`, so a layout change dates nothing.
 */
import { datedByData, sitemapEntries } from "../lib/sitemap.ts"

export const LASTMOD_FILE = "lib/sitemap-lastmod.json"

/** The part of `deno info --json` this script reads. */
export interface DenoInfo {
  roots: string[]
  modules: {
    specifier: string
    dependencies?: { code?: { specifier: string } }[]
  }[]
}

/** Whether a repository-relative path counts as a page's own source. */
export function isOwnSource(path: string): boolean {
  return (path.startsWith("routes/") || path.startsWith("lib/")) &&
    path !== "routes/_app.tsx"
}

/**
 * The page's own sources, repository-relative and sorted: the graph's root
 * and every module reached from it through own sources only. Type-only
 * imports are skipped: they change no output.
 */
export function ownSources(info: DenoInfo, rootUrl: string): string[] {
  const bySpecifier = new Map(info.modules.map((m) => [m.specifier, m]))
  const relative = (specifier: string) =>
    specifier.startsWith(rootUrl)
      ? decodeURIComponent(specifier.slice(rootUrl.length))
      : null
  const seen = new Set<string>()
  const queue = [...info.roots]
  while (queue.length > 0) {
    const specifier = queue.pop()!
    const path = relative(specifier)
    if (!path || !isOwnSource(path) || seen.has(path)) continue
    seen.add(path)
    for (const dep of bySpecifier.get(specifier)?.dependencies ?? []) {
      if (dep.code) queue.push(dep.code.specifier)
    }
  }
  return [...seen].sort()
}

/**
 * The route module Fresh serves a path from: `routes/<path>.tsx`, then
 * `routes/<path>/index.tsx`, then the section's `[slug].tsx`.
 */
export function routeModule(
  path: string,
  exists: (file: string) => boolean,
): string | undefined {
  const section = path.split("/")[1]
  return [
    `routes${path === "/" ? "/index" : path}.tsx`,
    `routes${path}/index.tsx`,
    `routes/${section}/[slug].tsx`,
  ].find(exists)
}

/**
 * `env` without `GIT_DIR` and friends: a git hook exports them, and they
 * would point git at the hook's repository instead of the command's `cwd`.
 */
export function withoutGitVars(
  env: Record<string, string>,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(env).filter(([k]) =>
      !["GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE"].includes(k)
    ),
  )
}

/** Runs a command in `cwd` and returns its stdout, without git's variables. */
export async function output(cmd: string, args: string[], cwd: string) {
  const o = await new Deno.Command(cmd, {
    args,
    cwd,
    env: withoutGitVars(Deno.env.toObject()),
    clearEnv: true,
    stdout: "piped",
  }).output()
  if (!o.success) throw new Error(`${cmd} ${args.join(" ")} failed`)
  return new TextDecoder().decode(o.stdout)
}

/**
 * The day (`YYYY-MM-DD`) of the newest commit that changed any of `files`.
 * `run` is replaceable so a test needs no git binary (CI's image has none).
 */
export async function newestCommitDate(
  files: string[],
  cwd: string,
  run: typeof output = output,
): Promise<string | undefined> {
  const date = await run(
    "git",
    ["log", "-1", "--format=%cs", "--", ...files],
    cwd,
  )
  return date.trim() || undefined
}

/** Sitemap path → the day its own sources last changed, for every dated page. */
export async function sitemapLastmods(
  root: string,
): Promise<Record<string, string>> {
  const rootUrl = new URL(`${root.replace(/\/?$/, "/")}`, "file://").href
  const exists = (file: string) => {
    try {
      return Deno.statSync(`${root}/${file}`).isFile
    } catch {
      return false
    }
  }
  const byModule = new Map<string, string | undefined>()
  const dates: Record<string, string> = {}
  for (const { loc } of sitemapEntries()) {
    if (datedByData(loc)) continue
    const module = routeModule(loc, exists)
    if (!module) {
      console.warn(`  sitemap-lastmod: no route module for ${loc}, no date`)
      continue
    }
    if (!byModule.has(module)) {
      const info = JSON.parse(
        await output("deno", ["info", "--json", module], root),
      ) as DenoInfo
      byModule.set(
        module,
        await newestCommitDate(ownSources(info, rootUrl), root),
      )
    }
    const date = byModule.get(module)
    if (date) dates[loc] = date
  }
  return dates
}

/** Writes {@link LASTMOD_FILE} under `root` and returns how many pages it dates. */
export async function writeSitemapLastmods(root = Deno.cwd()): Promise<number> {
  const dates = await sitemapLastmods(root)
  await Deno.writeTextFile(
    `${root}/${LASTMOD_FILE}`,
    `${JSON.stringify(dates, null, 2)}\n`,
  )
  return Object.keys(dates).length
}

if (import.meta.main) {
  console.log(`${await writeSitemapLastmods()} pages dated in ${LASTMOD_FILE}`)
}
