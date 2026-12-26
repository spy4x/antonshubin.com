/**
 * The deploy's way back to the last good version (#1090): the shell commands
 * the server runs, and the order `scripts/deploy.ts` runs them in.
 *
 * Before the upload the server tags the running image `<project>-web:previous`
 * and copies the compose and env files it runs with into a state folder outside
 * the app folder, which `rsync --delete` and the Docker build context never
 * see. A deploy that fails after that restores all three.
 *
 * Each command runs as `ssh <options> <server> '<command>'`, so none may hold a
 * single quote, and each must work in zsh and bash.
 */

import { SSH_OPTIONS } from "./ssh-options.ts"

/** Where one deploy lives on its server. */
export interface RemoteDeploy {
  /** The compose project; the service is `web`, container `<project>-web`. */
  project: string
  appDir: string
  /** Holds `compose.yml`, the env file and `purged-build`. */
  stateDir: string
  envFile: string
}

export const PRODUCTION = {
  server: "cloudlab",
  project: "antonshubincom",
  appDir: "~/apps/antonshubin.com",
  stateDir: "~/.local/state/antonshubin-deploy",
  envFile: ".env.prod",
}

/** How long `up --wait` may take for the container to become healthy. */
const WAIT_SECONDS = 90

/** The ssh call that runs `command` on `server`. */
export function sshCommand(server: string, command: string): string {
  return `ssh ${SSH_OPTIONS.join(" ")} ${server} '${command}'`
}

function compose(t: RemoteDeploy): string {
  return `docker compose -p ${t.project} --env-file ${t.envFile}`
}

/**
 * Saves the running version, only while it is healthy (or has no health check),
 * else keeps the one saved before. Prints the saved image's BUILD_ID and the
 * last purged build, for {@link parseSnapshot}.
 */
export function snapshotCommand(t: RemoteDeploy): string {
  const web = `${t.project}-web`
  const s = t.stateDir
  return [
    `mkdir -p ${s} && chmod 700 ${s} || exit 1`,
    `health=$(docker inspect --format "{{.State.Status}} {{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}" ${web} 2>/dev/null)`,
    `if [ "$health" = "running healthy" ] || [ "$health" = "running none" ]; then ` +
    `cp ${t.appDir}/compose.yml ${s}/compose.yml.new && ` +
    `cp -p ${t.appDir}/${t.envFile} ${s}/${t.envFile}.new && ` +
    `docker tag $(docker inspect --format "{{.Image}}" ${web}) ${web}:previous && ` +
    `mv ${s}/compose.yml.new ${s}/compose.yml && ` +
    `mv ${s}/${t.envFile}.new ${s}/${t.envFile} || exit 1; fi`,
    `echo "previous=$(docker image inspect --format "{{range .Config.Env}}{{println .}}{{end}}" ${web}:previous 2>/dev/null | sed -n s/^BUILD_ID=//p)"`,
    `echo "purged=$(cat ${s}/purged-build 2>/dev/null)"`,
  ].join("; ")
}

/** What {@link snapshotCommand} printed. */
export interface Snapshot {
  /** The build a rollback would restore. */
  previous?: string
  /** The build whose purge last succeeded. */
  purged?: string
}

/** Reads the snapshot's output; anything but a commit id counts as absent. */
export function parseSnapshot(output: string): Snapshot {
  const id = (key: string) =>
    output.match(new RegExp(`^${key}=([0-9a-f]{7,40})$`, "m"))?.[1]
  return { previous: id("previous"), purged: id("purged") }
}

/**
 * Builds and starts the uploaded code; fails unless it becomes healthy.
 *
 * Between the two, a one-off root container gives the server's data/ to the
 * image's `deno` user, so the new container can write there. It is a plain
 * `docker run`: `docker compose run` would copy the service's Traefik labels
 * and could receive visitors. Safe to run on every deploy.
 */
export function upCommand(t: RemoteDeploy, buildId: string): string {
  const build = `BUILD_ID=${buildId} ${compose(t)}`
  return [
    `cd ${t.appDir}`,
    "mkdir -p data",
    `${build} build`,
    `docker run --rm --network none --user root --entrypoint chown -v "$PWD/data:/data:z" ${t.project}-web:latest -R deno:deno /data`,
    `${build} up -d --no-build --wait --wait-timeout ${WAIT_SECONDS}`,
  ].join(" && ")
}

/** Restores the saved files and image and starts them without a build. */
export function rollbackCommand(t: RemoteDeploy): string {
  const web = `${t.project}-web`
  const s = t.stateDir
  return `cd ${t.appDir} && docker image inspect --format "{{.Id}}" ${web}:previous && ` +
    `cp -p ${s}/compose.yml ${s}/${t.envFile} . && ` +
    `docker tag ${web}:previous ${web}:latest && ` +
    `${compose(t)} up -d --no-build --wait --wait-timeout ${WAIT_SECONDS}`
}

export function recordPurgedCommand(t: RemoteDeploy, buildId: string): string {
  return `echo ${buildId} > ${t.stateDir}/purged-build`
}

/** Removes this project's untagged images; `:latest` and `:previous` stay. */
export function cleanupCommand(t: RemoteDeploy): string {
  return `docker image prune -f --filter label=com.docker.compose.project=${t.project}`
}

/** How often the build id check runs before a deploy counts as failed. */
const CHECK_ATTEMPTS = 3
const CHECK_PAUSE_MS = 5_000

/** The deploy's steps, injected so tests need no server. */
export interface DeploySteps {
  domain: string
  /** The build being deployed. */
  buildId: string
  /** The build the site served before the deploy, when it answered. */
  liveBefore: string | undefined
  snapshot: () => Promise<Snapshot>
  /** Uploads, builds and starts the new version. */
  release: () => Promise<void>
  /** True once the site serves `buildId`, false on timeout. */
  waitForBuild: (buildId: string) => Promise<boolean>
  /** The live build id check of the new version. */
  check: () => Promise<void>
  rollback: () => Promise<void>
  /** Purges what changed between each of `bases` and `buildId`. */
  purge: (buildId: string, bases: (string | undefined)[]) => Promise<void>
  cleanup: () => Promise<void>
  sleep?: (ms: number) => Promise<void>
  log?: (message: string) => void
  warn?: (message: string) => void
}

function text(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/**
 * Releases the new version and proves it live. A failure from the upload to the
 * check restores the saved version and throws the deploy's own error, so the
 * command still fails. Purge and image cleanup follow only what went live.
 */
export async function deployWithRollback(steps: DeploySteps): Promise<void> {
  const {
    buildId,
    liveBefore,
    sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    warn = console.warn,
  } = steps
  const saved = await steps.snapshot()
  try {
    await steps.release()
    if (!(await steps.waitForBuild(buildId))) {
      throw new Error(`${steps.domain}/sw.js did not serve ${buildId} in time`)
    }
    for (let attempt = 1;; attempt++) {
      try {
        await steps.check()
        break
      } catch (error) {
        if (attempt === CHECK_ATTEMPTS) throw error
        warn(`  ⚠️  ${text(error)}; checking again`)
        await sleep(CHECK_PAUSE_MS)
      }
    }
  } catch (error) {
    throw await rollBack(steps, saved, error)
  }
  await steps.purge(buildId, [liveBefore, saved.purged])
  try {
    await steps.cleanup()
  } catch (error) {
    warn(`  ⚠️  old images not removed: ${text(error)}`)
  }
}

/** Restores the saved version and returns the error the deploy ends with. */
async function rollBack(
  steps: DeploySteps,
  saved: Snapshot,
  cause: unknown,
): Promise<Error> {
  const { log = console.log, warn = console.warn } = steps
  warn(`  ❌ deploy failed: ${text(cause)}\n  rolling back...`)
  let failed = ""
  try {
    await steps.rollback()
  } catch (error) {
    failed = `\nrollback also failed: ${text(error)}`
    warn(`  ⚠️  ${failed.trim()}`)
  }
  const { previous } = saved
  if (previous && await steps.waitForBuild(previous)) {
    log(`  the previous version ${previous} is live`)
    // The edge may hold files of the version that failed.
    await steps.purge(previous, [steps.buildId, steps.liveBefore, saved.purged])
  } else {
    warn(
      `  🚨 THE SITE IS NOT CONFIRMED UP. Check https://${steps.domain} now; ` +
        `the manual command is in docs/deploy.md "Roll back".`,
    )
  }
  return new Error(`${text(cause)}${failed}`)
}
