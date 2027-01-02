#!/usr/bin/env -S deno run -A
/**
 * Deploy to the cloud server: rsync source + env file, docker compose up --build
 *
 * Never edits a tracked file — the build id that routes/sw.js.ts prints
 * comes from BUILD_ID, set below to the local commit hash and passed to the
 * remote build, so `git status` stays clean before and after a deploy.
 *
 * Usage:
 *   deno task deploy                     # newest full pass on main
 *   deno task deploy --hotfix FULL_SHA   # exact full pass on main
 *
 * Steps:
 *  -  Wait for a deploy already running on this machine, up to 30 minutes
 *     (scripts/deploy-lock.ts, #942)
 *  -  Fetch main and refuse an uncommitted change, or a HEAD that is not
 *     origin/main (scripts/deploy-source-check.ts, #1089)
 *  -  Prepare the verified commit separately, repeat verification and
 *     require a first-parent advance over the running container before writes.
 *  -  Refuse a .env.prod that is missing or differs from .env.prod.age
 *     (scripts/deploy-env-check.ts, #1132)
 *  0. Load every blog post as the server does and stop the deploy if one
 *     fails, such as a missing cover file (scripts/posts-check.ts, #928)
 *  0b. Write the gitignored lib/sitemap-lastmod.json from git history (#495)
 *  1. Rsync source (excluding .git, .age, node_modules, _fresh, data, and .dockerignore patterns)
 *  2. Rsync .env.prod separately (blocked by .dockerignore from step 1)
 *  3. SSH to the server: mkdir -p data, build with BUILD_ID=<commit hash>,
 *     give data/ to the image's `deno` user, then docker compose up -d
 *     --no-build --wait, which fails unless the container becomes healthy
 *  4. Wait (about 60 s at most) until /sw.js serves the new BUILD_ID
 *  5. Check that /tools and its client-entry script both carry BUILD_ID, the
 *     id Fresh versions assets with (#593), up to three times: different ids
 *     make hydrated images download twice.
 *     Before step 1 the server saves the running version; a failure from step 1
 *     to here restores it and the deploy still fails (#1090,
 *     scripts/deploy-rollback.ts).
 *  5b. Purge Cloudflare: /sw.js plus every static/ file changed since the build
 *     that was live before this deploy or since the last purged one (#268),
 *     then remove this project's untagged images. Both fail open. The token
 *     comes from .env.deploy, which is never uploaded.
 *  5c. Ask for every page in the live sitemap and print each that does not
 *     answer 200 (scripts/sitemap-check.ts, #1121). Fails open: it warns, and
 *     never rolls back or fails the deploy.
 *  6. Start the live Lighthouse check (scripts/lighthouse/live.ts) detached, as
 *     the transient user unit antonshubin-lighthouse-live: mobile and desktop
 *     scores of every page, a push through NTFY on a miss. Replaces a check
 *     still running. Fails open: the deploy neither waits for it nor fails.
 *
 * `data/` on the server holds the newsletter subscriber list, bind-mounted into
 * the container by compose.yml. Step 1 never deletes or overwrites it. Step 3
 * creates it on a fresh target and, after the build and before the new
 * container starts, gives it to the image's `deno` user, which the server runs
 * as. See docs/deploy.md.
 */

import { decryptEnvFiles } from "@spy4x/server/env-age64"
import { checkLiveBuildId } from "./build-id-check.ts"
import {
  envValue,
  liveBuildId,
  purgeAfterDeploy,
  waitForBuild,
} from "./cloudflare-purge.ts"
import { checkDeployEnv } from "./deploy-env-check.ts"
import { acquireDeployLock, deployLockPath } from "./deploy-lock.ts"
import {
  cleanupCommand,
  deployWithRollback,
  parseSnapshot,
  PRODUCTION,
  recordPurgedCommand,
  rollbackCommand,
  snapshotCommand,
  sshCommand,
  upCommand,
} from "./deploy-rollback.ts"
import { checkDeploySource, gitOutput } from "./deploy-source-check.ts"
import { checkPosts } from "./posts-check.ts"
import { failingSitemapPages } from "./sitemap-check.ts"
import { withSitemapDates } from "./sitemap-dates-file.ts"
import { SSH_OPTIONS } from "./ssh-options.ts"

/** Written by scripts/sitemap-lastmod.ts before the rsync, removed after it. */
const LASTMOD_FILE = "lib/sitemap-lastmod.json"

// Cloud server (23.88.101.28). antonshubin.com used to run on the home server
// as well; it was consolidated onto cloud, where Umami also lives — which is
// what lets the first-party /umami/ proxy work from Traefik labels alone.
const SERVER = PRODUCTION.server

const TARGET = {
  name: "production",
  project: PRODUCTION.project,
  envFile: ".env.prod",
  domain: "antonshubin.com",
}

const REMOTE_PATH = `${PRODUCTION.appDir}/`
const REMOTE = `${SERVER}:${REMOTE_PATH}`
/** rsync's remote shell: ssh that ends a dead connection. */
const RSH = `-e "ssh ${SSH_OPTIONS.join(" ")}"`

console.log(`\n  🎯 Deploying to ${TARGET.name} (${TARGET.domain})\n`)

async function run(
  cmd: string,
  cwd?: string,
): Promise<{ code: number; stdout: string; stderr: string }> {
  const p = new Deno.Command("bash", {
    args: ["-c", cmd],
    cwd,
    stdout: "piped",
    stderr: "piped",
  })
  const o = await p.output()
  return {
    code: o.code,
    stdout: new TextDecoder().decode(o.stdout),
    stderr: new TextDecoder().decode(o.stderr),
  }
}

/** Reads CLOUDFLARE_API_TOKEN from the environment or the local .env.deploy. */
function cloudflareToken(): string | undefined {
  const fromEnv = Deno.env.get("CLOUDFLARE_API_TOKEN")
  if (fromEnv) return fromEnv
  try {
    return envValue(
      Deno.readTextFileSync(".env.deploy"),
      "CLOUDFLARE_API_TOKEN",
    )
  } catch {
    return undefined
  }
}

/** Runs git in this checkout: the source check and the purge's static/ diff. */
async function git(
  args: string[],
): Promise<{ code: number; stdout: string; stderr: string }> {
  const o = await new Deno.Command("git", {
    args,
    stdout: "piped",
    stderr: "piped",
  }).output()
  return {
    code: o.code,
    stdout: new TextDecoder().decode(o.stdout),
    stderr: new TextDecoder().decode(o.stderr),
  }
}

/** Allow exactly one line. Cap both the process tree's time and captured bytes. */
async function readId(command: string, cwd: string): Promise<string> {
  const result = await new Deno.Command("bash", {
    cwd,
    args: ["-o", "pipefail", "-c", `timeout -k 5 90 ${command} | head -c 42`],
    stderr: "null",
  }).output()
  const line = new TextDecoder("utf-8", { ignoreBOM: true }).decode(
    result.stdout,
  )
  if (!result.success || !/^[a-f0-9]{4,40}\n$/.test(line)) {
    throw new Error("Missing or invalid release proof or live BUILD_ID")
  }
  return line.slice(0, -1)
}

/** Only the runner supplies executable deploy code, including for old releases. */
async function deploy() {
  const runner = Deno.cwd()
  if (import.meta.dirname !== `${runner}/scripts`) {
    throw new Error("Run the deploy script from its own checkout")
  }
  const initial = (await gitOutput(git, ["rev-parse", "HEAD"])).trim()
  const [mode, exact] = Deno.args
  if (
    Deno.args.length && (Deno.args.length !== 2 || mode !== "--hotfix" ||
      !/^[a-f0-9]{40}$/.test(exact))
  ) {
    throw new Error("Usage: deno task deploy [--hotfix FULL_SHA]")
  }
  // One deploy at a time: a second one waits here. This script and its static
  // imports are loaded already; the posts, git HEAD, the live build id and the
  // uploaded files are read after the wait. Never released: the kernel drops
  // the lock when the process ends, after success and Deno.exit(1) alike.
  const home = Deno.env.get("HOME")
  if (!home) throw new Error("HOME is not set: the deploy lock needs it")
  const lock = await acquireDeployLock(
    deployLockPath(home, SERVER, REMOTE_PATH),
  )

  const select = async (target?: string) => {
    const head = await checkDeploySource(git, false)
    if (head !== initial) throw new Error("Runner changed during deploy")
    const option = target ? `--verify ${target}` : "--latest"
    const sha = await readId(`bash scripts/hourly-main.sh ${option}`, runner)
    if (sha.length !== 40 || (target && sha !== target)) {
      throw new Error("Wrong release proof")
    }
    return sha
  }
  const sha = await select(exact)
  const dir = await Deno.makeTempDir({ prefix: "anton-release-" })
  const payload = `${dir}/site`
  await using _cleanup = {
    async [Symbol.asyncDispose]() {
      Deno.chdir(runner)
      if (added) {
        await gitOutput(git, ["worktree", "remove", "--force", payload])
      }
      await Deno.remove(dir, { recursive: true })
    },
  }
  let added = false
  await gitOutput(git, ["worktree", "add", "--detach", payload, sha])
  added = true
  Deno.chdir(payload)
  await decryptEnvFiles(payload)

  // Step 2 uploads the git-ignored env file, so it must match the committed
  // settings (scripts/deploy-env-check.ts, #1132).
  await checkDeployEnv(".", TARGET.envFile)

  // Step 0: refuse a build whose posts fail to load, before anything reaches
  // the server (scripts/posts-check.ts).
  checkPosts()

  // Build id that routes/sw.js.ts prints, for the purge step to read. Computed
  // locally instead of writing it into a tracked file, so the working tree
  // stays clean.
  const buildIdResult = await run("git rev-parse --short HEAD")
  if (buildIdResult.code !== 0) {
    throw new Error(buildIdResult.stderr)
  }
  const BUILD_ID = buildIdResult.stdout.trim()

  // Runs a command on the server and returns its output; throws when it fails.
  const remote = async (command: string) => {
    const result = await run(sshCommand(SERVER, command))
    if (result.code !== 0) {
      throw new Error(result.stderr)
    }
    return result.stdout
  }

  // The build live before this deploy, read from its /sw.js, so the purge knows
  // which static/ files changed. Unknown is fine: the last purged build remains.
  const liveBefore = await liveBuildId(TARGET.domain)
  const check = () => {
    console.log("  build id check...")
    return checkLiveBuildId(TARGET.domain, BUILD_ID)
  }
  if (
    await checkDeploySource(git, true) !== sha || !sha.startsWith(BUILD_ID) ||
    !BUILD_ID
  ) {
    throw new Error("Release checkout changed")
  }
  Deno.chdir(runner)
  if (await select(sha) !== sha) throw new Error("Release proof changed")
  const live = await readId(
    sshCommand(SERVER, `docker exec ${TARGET.project}-web printenv BUILD_ID`),
    runner,
  )
  const resolved =
    (await gitOutput(git, ["rev-parse", `--disambiguate=${live}`])).trim()
  const history =
    (await gitOutput(git, ["rev-list", "--first-parent", initial])).trim()
      .split("\n")
  const candidate = history.indexOf(sha)
  const current = history.indexOf(resolved)
  if (candidate < 0 || current < 0) {
    throw new Error("Cannot establish first-parent release order")
  }
  if (candidate >= current) {
    console.log(
      `Skipping ${BUILD_ID}: production is already at ${live} or ahead.`,
    )
    return
  }
  Deno.chdir(payload)

  /** Steps 1 to 3: upload, build and start the new version. */
  const release = async () => {
    // Step 1: source code (exclude env files via dockerignore filter).
    // `/data/` is excluded explicitly, not only through .dockerignore: rsync
    // never deletes an excluded path, even with --delete, and the subscriber
    // list there must survive a later edit of .dockerignore.
    // It carries the sitemap's lastmod dates, from git history the image lacks
    // (#495), in a gitignored file removed afterwards, also on a failure or a
    // signal. Writing it fails open: with no file the sitemap dates only the
    // posts and /blog. Imported inside the write step, not at the top, so a
    // module that fails to load is caught too.
    const r1 = await withSitemapDates(
      LASTMOD_FILE,
      async () => {
        const { writeSitemapLastmods } = await import("./sitemap-lastmod.ts")
        console.log(`  sitemap lastmod: ${await writeSitemapLastmods()} pages`)
      },
      () => {
        console.log("  rsync source...")
        return run(
          `rsync -avz --delete ${RSH} --exclude='.git' --exclude='.age/' --exclude='.env*' --exclude='node_modules/' --exclude='_fresh/' --exclude='/data/' --filter=':- .dockerignore' ./ ${REMOTE}`,
        )
      },
    )
    if (r1.code !== 0) {
      throw new Error(r1.stderr)
    }
    console.log(r1.stdout)

    // Step 2: env file (bypasses dockerignore)
    console.log("  rsync env file...")
    const r2 = await run(`rsync -avz ${RSH} ${TARGET.envFile} ${REMOTE}`)
    if (r2.code !== 0) {
      throw new Error(r2.stderr)
    }
    console.log(r2.stdout)

    // Step 3: build and restart on remote
    console.log("  docker compose...")
    console.log(await remote(upCommand(PRODUCTION, BUILD_ID)))
    console.log("  waiting for the new build...")
  }

  // Steps 1 to 5b, with the way back to the running version.
  await deployWithRollback({
    domain: TARGET.domain,
    buildId: BUILD_ID,
    liveBefore,
    snapshot: async () =>
      parseSnapshot(await remote(snapshotCommand(PRODUCTION))),
    release,
    waitForBuild: (buildId) => waitForBuild({ domain: TARGET.domain, buildId }),
    check,
    rollback: async () => {
      console.log(await remote(rollbackCommand(PRODUCTION)))
    },
    purge: (buildId, bases) =>
      purgeAfterDeploy({
        domain: TARGET.domain,
        buildId,
        bases,
        git,
        token: cloudflareToken,
        record: async (id) => {
          await remote(recordPurgedCommand(PRODUCTION, id))
        },
      }),
    cleanup: async () => {
      console.log(await remote(cleanupCommand(PRODUCTION)))
    },
  })

  Deno.chdir(runner)
  // Step 5c: every page in the sitemap. Only warns: the new version is up.
  try {
    const { total, failing } = await failingSitemapPages(TARGET.domain)
    if (failing.length === 0) {
      console.log(`  sitemap check: all ${total} pages answered 200`)
    } else {
      console.warn(
        `  ⚠️ sitemap check: ${total - failing.length} of ${total} pages ` +
          `answered 200. Failing:\n    ${failing.join("\n    ")}`,
      )
    }
  } catch (error) {
    console.warn(`  ⚠️ sitemap check did not run (${error})`)
  }

  // Step 6: the live Lighthouse check, detached (about 15-20 min) in a user unit
  // that replaces one still running. Never fails or delays the deploy.
  try {
    const { systemdRunArgs } = await import("./lighthouse/live.ts")
    await new Deno.Command("systemctl", {
      args: ["--user", "stop", "antonshubin-lighthouse-live"],
      stdout: "null",
      stderr: "null",
    }).output().catch(() => {})
    const started = await new Deno.Command("systemd-run", {
      args: systemdRunArgs(
        Deno.execPath(),
        Deno.cwd(),
        Deno.env.get("CHROME_PATH"),
      ),
      stdout: "null",
      stderr: "piped",
    }).output()
    if (started.code !== 0) {
      throw new Error(new TextDecoder().decode(started.stderr).trim())
    }
    console.log(
      "  live Lighthouse running: journalctl --user -u antonshubin-lighthouse-live -f",
    )
  } catch (error) {
    console.warn(
      `  live Lighthouse not started (${error}); run: deno task lighthouse:live`,
    )
  }

  lock.complete(sha)
  console.log(`✅ Deploy to ${TARGET.name} complete`)
}

try {
  await deploy()
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  Deno.exit(1)
}
