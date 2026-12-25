// The Lighthouse and Chrome that runner.ts and turns.ts share: the npm pins, the profile of
// LIGHTHOUSE_PROFILE (mobile with Lighthouse's default config, desktop with its desktop config,
// else exit 2), one Chrome that a signal stops, and one Lighthouse run in it.
import { type Plan, readProfile } from "./verdict.ts"

// Imported through variables, so the project's `deno check` checks this file but never resolves
// these packages: under deno.json they would need node_modules entries and deno.lock lines.
// They are locked in deno.lock beside this file, which every run uses frozen. After changing a
// pin, delete that deno.lock (deno cache only adds to one, so the old pin would stay), then make it
// again from the repository root with the versions below. What the pins depend on can move to a
// newer version too:
//   deno cache --no-config --node-modules-dir=none --minimum-dependency-age=1440 \
//     --lock=scripts/lighthouse/deno.lock npm:lighthouse@12.6.1 \
//     npm:lighthouse@12.6.1/core/config/desktop-config.js npm:chrome-launcher@1.2.0
const LIGHTHOUSE = `npm:lighthouse@12.6.1`
const DESKTOP_CONFIG = `npm:lighthouse@12.6.1/core/config/desktop-config.js`
const CHROME_LAUNCHER = `npm:chrome-launcher@1.2.0`
const { default: lighthouse } = await import(LIGHTHOUSE)
const { launch } = await import(CHROME_LAUNCHER)

let profile: `mobile` | `desktop`
try {
  profile = readProfile(Deno.env.get(`LIGHTHOUSE_PROFILE`))
} catch (error) {
  console.error((error as Error).message)
  Deno.exit(2)
}
const lighthouseConfig = profile === `desktop`
  ? (await import(DESKTOP_CONFIG)).default
  : undefined

/** Starts Chrome on the profile folder; `run` is one Lighthouse run of a URL in it. */
export async function startChrome(
  chromePath: string,
  plan: Plan,
  userDataDir: string,
) {
  await Deno.mkdir(userDataDir, { recursive: true })
  // chrome-launcher starts Chrome in its own process group, so a signal to this process does not
  // reach it: stop Chrome before exiting on one (run.sh sends TERM on its own exit).
  const chrome = await launch({
    chromePath,
    chromeFlags: plan.chromeFlags,
    userDataDir,
  })
  for (const [signal, code] of [[`SIGTERM`, 143], [`SIGINT`, 130]] as const) {
    Deno.addSignalListener(signal, async () => {
      await chrome.kill()
      Deno.exit(code)
    })
  }
  return {
    kill: () => chrome.kill(),
    async run(url: string) {
      const result = await lighthouse(url, {
        port: chrome.port,
        output: [`json`, `html`],
        logLevel: `error`,
        disableFullPageScreenshot: plan.disableFullPageScreenshot,
        blockedUrlPatterns: plan.blockedUrlPatterns,
      }, lighthouseConfig)
      if (!result) throw new Error(`Lighthouse returned no result for ${url}`)
      if (result.lhr.runtimeError) {
        console.error(`${url}: ${result.lhr.runtimeError.message}`)
      }
      return result
    },
  }
}
