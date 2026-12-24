#!/usr/bin/env -S deno run -A
/**
 * Umami reports as code (#318): the Goals and Funnels this site's analytics
 * rely on, created or updated through Umami's reports API so they can be
 * rebuilt from the repository instead of clicked together in the UI.
 *
 * The sync is `syncUmamiReports` from `@spy4x/integrations/umami`: it lists the
 * website's saved reports, matches each definition below by name, updates a
 * match whose settings differ, creates a missing one and leaves every other
 * report alone, so a second run changes nothing. This file keeps only the
 * site's report list, its retirements and the CLI.
 *
 * The one deletion is a report this script once managed and has since retired
 * (`RETIRED_REPORTS`): matched by exact name and only when its description
 * still carries `MANAGED`, so a report made by hand is never removed.
 *
 * `--dry-run` still lists the saved reports (a read), then prints the changes
 * it would make instead of sending them. See docs/analytics.md.
 */
import { syncUmamiReports, type UmamiReport } from "@spy4x/integrations/umami"

/** Where and as whom the script talks to Umami. */
export interface UmamiConfig {
  apiUrl: string
  token: string
  websiteId: string
}

/** The structured result of a run. */
export interface RunResult {
  success: boolean
  output: string[]
  error?: string
}

/** The marker every managed report's description ends with. */
export const MANAGED =
  "Managed by scripts/umami-reports.ts in spy4x/antonshubin.com."

/** Minutes a visitor has to complete a funnel, from its first step. */
export const FUNNEL_WINDOW_MINUTES = 60

function goal(event: string, question: string): UmamiReport {
  return {
    name: `Goal: ${event}`,
    type: "goal",
    description: `${question} ${MANAGED}`,
    parameters: { type: "event", value: event },
  }
}

/**
 * Every report the script manages, by name. The event names are the ones in
 * docs/analytics.md. A path step ending in `*` matches by prefix, so `/*` is
 * any page (`getFunnel.ts` turns a leading or trailing `*` into `%`). A later
 * step may match the same event as the step before it (`getFunnel.ts` compares
 * `created_at between` the earlier step and its window, inclusive), so a
 * direct landing on `/book` counts for both `/*` and `/book`.
 * The two-step booking funnel is the same question without the entry step.
 */
export const REPORTS: UmamiReport[] = [
  goal("book", "How many Book clicks, across every place they sit?"),
  goal("brief-sent", "How many written briefs actually reached Anton?"),
  goal("call-booked", "How many intro calls were actually booked?"),
  goal("newsletter-signup", "How many newsletter signups succeeded?"),
  goal("post-read", "How many post views reached the end of the post?"),
  {
    name: "Funnel: any page → /book → call-booked",
    type: "funnel",
    description:
      `Of all visitors, how many open the booking page, and how many of those book a call? ${MANAGED}`,
    parameters: {
      window: FUNNEL_WINDOW_MINUTES,
      steps: [
        { type: "path", value: "/*" },
        { type: "path", value: "/book" },
        { type: "event", value: "call-booked" },
      ],
    },
  },
  {
    name: "Funnel: /book → call-booked",
    type: "funnel",
    description:
      `Of the visitors who open the booking page, how many book a call? ${MANAGED}`,
    parameters: {
      window: FUNNEL_WINDOW_MINUTES,
      steps: [
        { type: "path", value: "/book" },
        { type: "event", value: "call-booked" },
      ],
    },
  },
  {
    name: "Funnel: case page → /book → call-booked",
    type: "funnel",
    description:
      `Of the visitors who open a client case page, how many open the booking page, and how many of those book a call? ${MANAGED}`,
    parameters: {
      window: FUNNEL_WINDOW_MINUTES,
      steps: [
        { type: "path", value: "/work/*" },
        { type: "path", value: "/book" },
        { type: "event", value: "call-booked" },
      ],
    },
  },
  {
    name: "Funnel: any page → brief-sent",
    type: "funnel",
    description: `How many visitors send a written brief? ${MANAGED}`,
    parameters: {
      window: FUNNEL_WINDOW_MINUTES,
      steps: [
        { type: "path", value: "/*" },
        { type: "event", value: "brief-sent" },
      ],
    },
  },
  // Umami's `getFunnel.ts` turns trailing `*` into SQL `%` with no exclusion,
  // so `/blog/*` would match `/blog/topic/<id>` filter clicks as posts. Ending
  // on `post-read` (fired only by `islands/PostRead.tsx` on `/blog/<slug>`)
  // avoids counting filter clicks as reading a post (#728).
  {
    name: "Funnel: /blog → post-read",
    type: "funnel",
    description:
      `Of visitors who open /blog, how many go on to read a post? ${MANAGED}`,
    parameters: {
      window: FUNNEL_WINDOW_MINUTES,
      steps: [
        { type: "path", value: "/blog" },
        { type: "event", value: "post-read" },
      ],
    },
  },
]

/**
 * Reports this script created once and no longer wants, by exact name. The
 * booking page moved from `/contact-me` to `/book` (#190), so its two funnels
 * were renamed; the old ones would otherwise stay in Umami, labelled as
 * managed, counting a path nobody visits any more. A name stays here after
 * its first deletion, so an instance that missed that run is cleaned too.
 */
export const RETIRED_REPORTS: readonly string[] = [
  "Funnel: any page → /contact-me → call-booked",
  "Funnel: /contact-me → call-booked",
]

/** Reads the three Umami settings; throws naming every one that is missing. */
export function readConfig(
  get: (name: string) => string | undefined = (n) => Deno.env.get(n),
): UmamiConfig {
  const names = ["UMAMI_API_URL", "UMAMI_API_TOKEN", "UMAMI_ID"] as const
  const missing = names.filter((n) => !get(n))
  if (missing.length > 0) {
    throw new Error(`Missing required env: ${missing.join(", ")}`)
  }
  return {
    apiUrl: get("UMAMI_API_URL")!.replace(/\/$/, ""),
    token: get("UMAMI_API_TOKEN")!,
    websiteId: get("UMAMI_ID")!,
  }
}

/**
 * Syncs `REPORTS` and returns one line per change (`[dry-run] ` first on a
 * change that is not `unchanged`, when `dryRun`). Never throws: a failed call
 * ends the run with `success: false`, and the calls already sent stay applied
 * (running again finishes the rest).
 */
export async function syncReports(
  config: UmamiConfig,
  options: { dryRun?: boolean; fetchFn?: typeof fetch } = {},
): Promise<RunResult> {
  const { dryRun = false, fetchFn } = options
  const result = await syncUmamiReports({
    baseUrl: config.apiUrl,
    token: config.token,
    websiteId: config.websiteId,
    reports: REPORTS,
    dryRun,
    retire: { names: [...RETIRED_REPORTS], marker: MANAGED },
    fetch: fetchFn,
  })
  if (!result.success) {
    return { success: false, output: [], error: result.error }
  }
  return {
    success: true,
    output: result.output.map(({ action, name }) =>
      `${dryRun && action !== "unchanged" ? "[dry-run] " : ""}${
        action.padEnd(9)
      }  ${name}`
    ),
  }
}

if (import.meta.main) {
  const dryRun = Deno.args.includes("--dry-run")
  const result = await syncReports(readConfig(), { dryRun })
  for (const line of result.output) console.log(line)
  if (!result.success) {
    console.error(`Failed: ${result.error}`)
    Deno.exit(1)
  }
}
