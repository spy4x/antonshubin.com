// The Lighthouse check of the live site (`deno task lighthouse:live [base URL]`, started by
// scripts/deploy.ts after a deploy): every page of lighthouserc.json on the mobile, then the
// desktop profile, against https://antonshubin.com. A miss or a failed measurement is pushed
// through NTFY (NTFY_URL, NTFY_TOPIC, NTFY_TOKEN from the environment or .env.deploy). Exits 0
// unless stopped by SIGTERM, so it never fails a deploy; each profile's result is in its summary
// line.
// Reports land in .lighthouseci/live/<profile>/. docs/deploy.md has the whole picture.
import { stripAnsiCode } from "jsr:@std/fmt@^1.0.8/colors"
import { envValue } from "../cloudflare-purge.ts"
import { sendNtfy } from "../weekly-numbers.ts"

export const PROFILES = [`mobile`, `desktop`] as const
export type Profile = typeof PROFILES[number]

/** How one profile's runner ended: its exit code and everything it printed. */
export interface ProfileResult {
  code: number
  output: string
}

const BUDGET_MARKER = `Below the Lighthouse budget twice:`

/**
 * The push for a live run, or null when every profile passed. A profile that exited 1 and printed
 * the budget marker missed the budget; any other failure (Deno also exits 1 on a crash) means it
 * could not measure, and that wins the title when both happened, since a profile nobody measured
 * is the worse news. A crash sends its first `error:` line, else its last five lines.
 * A profile not in `results` has not finished and is left out.
 */
export function liveOutcome(
  results: Partial<Record<Profile, ProfileResult>>,
): { title: string; body: string } | null {
  const failing = PROFILES.filter((p) => (results[p]?.code ?? 0) !== 0)
  if (failing.length === 0) return null
  const marker = (p: Profile) =>
    results[p]!.code === 1 ? results[p]!.output.indexOf(BUDGET_MARKER) : -1
  const missed = failing.every((p) => marker(p) >= 0)
  const body = failing.map((profile) => {
    const { code, output } = results[profile]!
    const plain = stripAnsiCode(output).trim().split(`\n`)
    const lines = marker(profile) >= 0
      ? output.slice(marker(profile))
      : plain.find((line) => line.startsWith(`error:`)) ??
        plain.slice(-5).join(`\n`)
    return `${profile} (exit ${code}):\n${lines}`
  }).join(`\n\n`)
  const what = missed ? `below budget` : `could not measure`
  return { title: `antonshubin.com: live Lighthouse ${what}`, body }
}

/**
 * Ends a check stopped by SIGTERM: stops the runner, then pushes the reason and the failure of any
 * profile that had finished when this was called.
 */
export async function pushStopped(
  results: Partial<Record<Profile, ProfileResult>>,
  stopRunner: () => Promise<void>,
  push: (body: string) => Promise<unknown>,
): Promise<void> {
  // Read before the first await: the runner stopped below resolves measure(), which stores the
  // unfinished profile as a failure.
  const finished = liveOutcome(results)
  await stopRunner()
  const reason = `stopped by SIGTERM (a new deploy or the 45-minute deadline)`
  await push(finished ? `${reason}\n\n${finished.body}` : reason)
}

/**
 * The `deno` arguments that run runner.ts for one profile: its packages come from the committed
 * deno.lock beside it, frozen, and Deno lets it write only its report and scratch folders. The
 * programs it starts are not limited.
 */
export function runnerArgs(
  root: string,
  profile: Profile,
  base: string,
  scratch: string,
): string[] {
  const here = `${root}/scripts/lighthouse`
  const reports = `${root}/.lighthouseci/live/${profile}`
  return [
    `run`,
    `--no-prompt`,
    `--allow-env`,
    `--allow-sys`,
    `--allow-net`,
    `--allow-read`,
    // Unrestricted on purpose: limited to Chrome's path, chrome.kill() fails and Chrome stays.
    `--allow-run`,
    `--allow-write=${reports},${scratch}`,
    `--no-config`,
    `--lock=${here}/deno.lock`,
    `--frozen`,
    `--node-modules-dir=none`,
    `--minimum-dependency-age=1440`,
    `${here}/runner.ts`,
    `${here}/lighthouserc.json`,
    reports,
    base,
    `${scratch}/chrome`,
  ]
}

/** The `systemd-run` arguments that start this script as a transient user unit with a deadline. */
export function systemdRunArgs(
  denoPath: string,
  cwd: string,
  chromePath?: string,
): string[] {
  return [
    `--user`,
    `--unit=antonshubin-lighthouse-live`,
    `--collect`,
    `-p`,
    `RuntimeMaxSec=2700`,
    `--working-directory=${cwd}`,
    ...(chromePath ? [`--setenv=CHROME_PATH=${chromePath}`] : []),
    denoPath,
    `run`,
    `-A`,
    `scripts/lighthouse/live.ts`,
  ]
}

/** `CHROME_PATH`, else the newest Chromium Playwright installed, else undefined (as run.sh). */
async function findChrome(): Promise<string | undefined> {
  const fromEnv = Deno.env.get(`CHROME_PATH`)
  if (fromEnv) return fromEnv
  const browsers = Deno.env.get(`PLAYWRIGHT_BROWSERS_PATH`) ??
    `${Deno.env.get(`HOME`)}/.cache/ms-playwright`
  const found: string[] = []
  try {
    for await (const dir of Deno.readDir(browsers)) {
      if (!dir.name.startsWith(`chromium-`)) continue
      for await (const sub of Deno.readDir(`${browsers}/${dir.name}`)) {
        if (!sub.name.startsWith(`chrome-linux`)) continue
        const chrome = `${browsers}/${dir.name}/${sub.name}/chrome`
        if (await Deno.stat(chrome).then((s) => s.isFile, () => false)) {
          found.push(chrome)
        }
      }
    }
  } catch { /* no Playwright folder: no Chromium */ }
  return found.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    .at(-1)
}

/** The profile being measured: its runner and scratch folder, both cleaned up on SIGTERM. */
let running: { child: Deno.ChildProcess; scratch: string } | undefined

/** Runs runner.ts for one profile as run.sh does, printing and keeping its output. */
async function measure(
  profile: Profile,
  base: string,
  root: string,
  chromePath: string,
): Promise<ProfileResult> {
  const scratch = await Deno.makeTempDir()
  try {
    const child = new Deno.Command(Deno.execPath(), {
      args: runnerArgs(root, profile, base, scratch),
      cwd: scratch,
      // Chrome's own temporary files land in the scratch folder too, so removing it removes them.
      env: {
        CHROME_PATH: chromePath,
        LIGHTHOUSE_PROFILE: profile,
        TMPDIR: scratch,
      },
      stdout: `piped`,
      stderr: `piped`,
    }).spawn()
    running = { child, scratch }
    let output = ``
    const decoder = new TextDecoder()
    const drain = (
      stream: ReadableStream<Uint8Array>,
      sink: typeof Deno.stdout,
    ) =>
      stream.pipeTo(
        new WritableStream({
          write(chunk) {
            output += decoder.decode(chunk, { stream: true })
            return sink.write(chunk).then(() => {})
          },
        }),
      )
    await Promise.all([
      drain(child.stdout, Deno.stdout),
      drain(child.stderr, Deno.stderr),
    ])
    return { code: (await child.status).code, output }
  } finally {
    await Deno.remove(scratch, { recursive: true }).catch(() => {})
    running = undefined
  }
}

/** NTFY settings from the environment first, else the gitignored `.env.deploy`; never printed. */
async function ntfyEnv(
  root: string,
): Promise<{ get(name: string): string | undefined }> {
  const text = await Deno.readTextFile(`${root}/.env.deploy`).catch(() => ``)
  return { get: (name) => Deno.env.get(name) || envValue(text, name) }
}

if (import.meta.main) {
  const base = (Deno.args[0] ?? `https://antonshubin.com`).replace(/\/$/, ``)
  const root = new URL(`../../`, import.meta.url).pathname.replace(/\/$/, ``)
  const chromePath = await findChrome()
  // A new deploy or the unit's deadline stops this with SIGTERM, and Deno runs no `finally` on a
  // signal: stop the runner (it stops Chrome), remove its scratch folder and push before exiting.
  // Once stopping, the loop below starts no other profile and sends no other push.
  const results: Partial<Record<Profile, ProfileResult>> = {}
  let stopping: Promise<never> | undefined
  const stop = async (): Promise<never> => {
    const now = running
    await pushStopped(results, async () => {
      try {
        now?.child.kill(`SIGTERM`)
      } catch { /* the runner already exited */ }
      await now?.child.status
      if (now) {
        await Deno.remove(now.scratch, { recursive: true }).catch(() => {})
      }
    }, async (body) =>
      await sendNtfy(
        body,
        await ntfyEnv(root),
        `antonshubin.com: live Lighthouse could not measure, stopped`,
      ))
    Deno.exit(143)
  }
  Deno.addSignalListener(`SIGTERM`, () => {
    stopping ??= stop()
  })
  for (const profile of PROFILES) {
    if (stopping) await stopping
    const result = chromePath
      ? await measure(profile, base, root, chromePath)
      : { code: 127, output: `no Chromium found: set CHROME_PATH` }
    results[profile] = result
    console.log(
      `live Lighthouse ${profile}: ${
        result.code === 0 ? `pass` : `exit ${result.code}`
      }`,
    )
  }
  if (stopping) await stopping
  const outcome = liveOutcome(results)
  if (outcome) await sendNtfy(outcome.body, await ntfyEnv(root), outcome.title)
}
