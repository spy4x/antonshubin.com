import {
  assert,
  assertEquals,
  assertStringIncludes,
} from "jsr:@std/assert@^1.0.0"
import {
  liveOutcome,
  type Profile,
  type ProfileResult,
  pushStopped,
  systemdRunArgs,
} from "./live.ts"

const OK: ProfileResult = { code: 0, output: `all fine` }
const MISS: ProfileResult = {
  code: 1,
  output:
    `noise\nBelow the Lighthouse budget twice:\nfirst: /about performance 0.9`,
}
const BROKEN: ProfileResult = { code: 2, output: `a\nb\nChrome crashed` }

Deno.test(`liveOutcome is null when both profiles pass`, () => {
  assertEquals(liveOutcome({ mobile: OK, desktop: OK }), null)
})

Deno.test(`liveOutcome reports a mobile miss as below budget with its lines`, () => {
  const out = liveOutcome({ mobile: MISS, desktop: OK })
  assertEquals(out?.title, `antonshubin.com: live Lighthouse below budget`)
  assertStringIncludes(out!.body, `mobile (exit 1)`)
  assertStringIncludes(out!.body, `first: /about performance 0.9`)
  assert(
    !out!.body.includes(`noise`),
    `lines before the marker are not part of the body`,
  )
  assert(!out!.body.includes(`desktop`))
})

Deno.test(`liveOutcome names desktop when only desktop misses`, () => {
  const out = liveOutcome({ mobile: OK, desktop: MISS })
  assertEquals(out?.title, `antonshubin.com: live Lighthouse below budget`)
  assertStringIncludes(out!.body, `desktop (exit 1)`)
  assert(!out!.body.includes(`mobile`))
})

Deno.test(`liveOutcome says could not measure for any exit but 0 and 1`, () => {
  const out = liveOutcome({ mobile: BROKEN, desktop: OK })
  assertEquals(out?.title, `antonshubin.com: live Lighthouse could not measure`)
  assertStringIncludes(out!.body, `mobile (exit 2)`)
  assertStringIncludes(out!.body, `Chrome crashed`)
})

Deno.test(`liveOutcome says could not measure for exit 1 without the budget marker (a crash)`, () => {
  const crash = { code: 1, output: `error: Chrome failed to launch` }
  const out = liveOutcome({ mobile: OK, desktop: crash })
  assertEquals(out?.title, `antonshubin.com: live Lighthouse could not measure`)
  assertStringIncludes(out!.body, `Chrome failed to launch`)
})

Deno.test(`liveOutcome says could not measure for the budget marker with an exit but 1`, () => {
  const out = liveOutcome({
    mobile: { code: 2, output: MISS.output },
    desktop: OK,
  })
  assertEquals(out?.title, `antonshubin.com: live Lighthouse could not measure`)
})

Deno.test(`liveOutcome sends a crash's error line without colour codes or stack frames`, () => {
  const crash = {
    code: 1,
    output: [
      `\x1b[0m\x1b[1m\x1b[31merror\x1b[0m: Uncaught Error: spawn /nonexistent/chrome ENOENT`,
      `    at ChildProcess._handle.onexit (ext:deno_node/child_process.ts:1:1)`,
      `    at \x1b[36mone\x1b[0m (file:///a.ts:1:1)`,
      `    at two (file:///a.ts:2:2)`,
      `    at three (file:///a.ts:3:3)`,
      `    at four (file:///a.ts:4:4)`,
    ].join(`\n`),
  }
  const out = liveOutcome({ mobile: crash, desktop: OK })
  assertEquals(
    out?.body,
    `mobile (exit 1):\nerror: Uncaught Error: spawn /nonexistent/chrome ENOENT`,
  )
})

Deno.test(`liveOutcome lets could not measure win over a miss and lists both profiles`, () => {
  const out = liveOutcome({ mobile: MISS, desktop: BROKEN })
  assertEquals(out?.title, `antonshubin.com: live Lighthouse could not measure`)
  assertStringIncludes(out!.body, `mobile (exit 1)`)
  assertStringIncludes(out!.body, `desktop (exit 2)`)
})

Deno.test(`liveOutcome says could not measure when Chromium is not found`, () => {
  const none = { code: 127, output: `no Chromium found: set CHROME_PATH` }
  const out = liveOutcome({ mobile: none, desktop: none })
  assertEquals(out?.title, `antonshubin.com: live Lighthouse could not measure`)
  assertStringIncludes(out!.body, `no Chromium found`)
})

const STOPPED = `stopped by SIGTERM (a new deploy or the 45-minute deadline)`

/** What a stopped check pushes; stopping the runner stores `killed`, as measure() does. */
async function stoppedPush(
  results: Partial<Record<Profile, ProfileResult>>,
  killed: Profile,
): Promise<string> {
  let pushed = ``
  await pushStopped(results, () => {
    results[killed] = { code: 143, output: `killed` }
    return Promise.resolve()
  }, (body) => Promise.resolve(pushed = body))
  return pushed
}

Deno.test(`a check stopped in mobile pushes only the reason`, async () => {
  assertEquals(await stoppedPush({}, `mobile`), STOPPED)
})

Deno.test(`a check stopped in desktop after mobile passed pushes only the reason`, async () => {
  assertEquals(await stoppedPush({ mobile: OK }, `desktop`), STOPPED)
})

Deno.test(`a stopped check includes a finished mobile error, not the killed desktop`, async () => {
  assertEquals(
    await stoppedPush({ mobile: BROKEN }, `desktop`),
    `${STOPPED}\n\nmobile (exit 2):\na\nb\nChrome crashed`,
  )
})

Deno.test(`systemdRunArgs sets CHROME_PATH only when it is known`, () => {
  const without = systemdRunArgs(`/bin/deno`, `/repo`)
  assert(!without.some((a) => a.includes(`CHROME_PATH`)))
  const withChrome = systemdRunArgs(`/bin/deno`, `/repo`, `/opt/chrome`)
  assert(withChrome.includes(`--setenv=CHROME_PATH=/opt/chrome`))
})

Deno.test(`systemdRunArgs runs deno by its absolute path with a deadline and no secret`, () => {
  const args = systemdRunArgs(`/bin/deno`, `/repo`)
  assertEquals(args.slice(-4), [
    `/bin/deno`,
    `run`,
    `-A`,
    `scripts/lighthouse/live.ts`,
  ])
  assert(args.includes(`RuntimeMaxSec=2700`))
  assert(args.includes(`--working-directory=/repo`))
  assert(!args.join(` `).includes(`NTFY`))
})
