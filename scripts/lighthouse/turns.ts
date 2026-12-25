// Measures each page whose bytes differ from the base's on both builds in turn, on one machine and
// in one Chrome, for run.sh: `deno run ... turns.ts <changed.json> <this site's URL>
// <base site's URL> <Chrome profile dir> <lighthouserc.json>`. changed.json is compare.ts's list of
// those pages. Each build gets TURNS runs, and which goes first alternates, so what else loads the
// host falls on both alike. Every page is measured and logged with both score lists. Exits 3 when
// some page's median here is over TURN_MARGIN below the base's, or a run has no performance score
// (verdict.ts); any other failure exits with another code.
import { startChrome } from "./chrome.ts"
import { keepsUpWithBase, median, readPlan, TURNS } from "./verdict.ts"

const [changedFile, head, base, userDataDir, configPath] = Deno.args
const chromePath = Deno.env.get(`CHROME_PATH`)
if (!chromePath) throw new Error(`CHROME_PATH is not set`)
const plan = readPlan(JSON.parse(await Deno.readTextFile(configPath)))
const pages: string[] = JSON.parse(await Deno.readTextFile(changedFile))
if (pages.length === 0) throw new Error(`${changedFile} names no page`)

const chrome = await startChrome(chromePath, plan, userDataDir)
let slower = false
try {
  for (const page of pages) {
    const here: (number | null)[] = []
    const there: (number | null)[] = []
    const sides = [[head, here], [base, there]] as const
    for (let i = 0; i < TURNS; i++) {
      for (const [site, scores] of i % 2 ? sides.toReversed() : sides) {
        const { lhr } = await chrome.run(site + page)
        scores.push(lhr.categories.performance?.score ?? null)
      }
    }
    const keeps = keepsUpWithBase(here, there)
    slower ||= !keeps
    const list = (scores: (number | null)[]) =>
      `[${scores.map(String).join(`, `)}] median ${median(scores)}`
    console.log(
      `${page}  performance here ${list(here)}, base ${list(there)}: ${
        keeps ? `pass` : `FAIL`
      }`,
    )
  }
} finally {
  await chrome.kill()
}
if (slower) Deno.exit(3)
