/**
 * The "Why not just AI?" page's words, in English: the old website's wording, kept as it was. The
 * proof figures, promises and offers are read from `content/home.ts`, so a figure or a price changes
 * in one place.
 */
import type { ComparisonRow } from "@spy4x/preact-ui/comparison-table"
import { HOME_AI_PATH, promise, PROOF } from "./home.ts"
import { firstSentence } from "./work.ts"

export const WHY_NOT_JUST_AI_PATH = HOME_AI_PATH

/** The bare page name for the breadcrumb. */
export const WHY_NOT_JUST_AI_NAME = `Why not just AI?`

/** The `<title>`: the old one, shortened to the 60 characters a result shows. */
export const WHY_NOT_JUST_AI_TITLE = `Hire a developer or use AI? An honest answer — Anton Shubin`

/** The meta description. */
export const WHY_NOT_JUST_AI_DESCRIPTION =
  `I use AI coding agents every day. What they do well, what I add on top, and when an AI subscription alone is enough for your product.`

export const WHY_NOT_JUST_AI_H1 = `Why hire me instead of an AI subscription?`

/** The answer in one paragraph: the line answer engines quote. */
export const WHY_NOT_JUST_AI_LEAD =
  `An AI subscription writes code. I take the whole software side off your plate: I decide what to build and what to leave out, set the rules the AI works to, hire and lead the team when you need one, run it in production and answer for the result.`

/** The public repository the agents' rules live in. */
export const DOTFILES_URL = `https://github.com/spy4x/dotfiles`

/** The fact card's "AI tools" row. */
export const AI_TOOLS_FACT = `I use AI coding agents every day. My rules for them are public.`

/** The fact card's "Track record" row: one proof line, no stacked badges. */
export const TRACK_RECORD_PARTS = [
  `${PROOF.topPercent} on Upwork`,
  `${PROOF.jobSuccess} Job Success`,
  `${PROOF.projects} projects`,
]

export const ENOUGH_HEADING = `When a subscription is enough`
export const ENOUGH_INTRO = `Often it is, and then you don't need me yet.`
export const ENOUGH_CASES: string[] = [
  `You want a clickable prototype to show a few potential customers.`,
  `It is a landing page, an internal tool or a script that nobody's money or data depends on.`,
  `You are an engineer with the time to set the rules and check the agents' work yourself.`,
  `You are still finding out whether anyone wants the product.`,
]
export const ENOUGH_CLOSING = `Come to me when real users, real money or real data depend on it.`
/** The one link to the post that answers the same question honestly. */
export const ENOUGH_POST = {
  href: `/blog/do-you-need-a-developer-ai-app`,
  before: `Not sure which side of that line you are on? `,
  label: `Take the quiz in the post on whether you need a developer`,
  after: `.`,
}

export const COMPARISON_HEADING = `What I add on top`
/** The post that walks one real change through what the table claims. */
export const ADDED_POST = {
  href: `/blog/what-a-developer-adds-to-ai`,
  label: `One real change, from review to fix`,
}
export const COMPARISON_CAPTION = `What you get from each`
export const COMPARISON_PRODUCTS = [`Me, with AI agents`, `An AI subscription on its own`] as const
/**
 * When the table was last checked against how I work: the spec's date, as a UTC midnight that the
 * table formats in UTC, so no server time zone moves it.
 */
export const COMPARISON_CHECKED_ON = new Date(Date.UTC(2026, 10, 9))
export const COMPARISON_METHOD =
  `Based on how I work today, described in my public agent rules, and on my own measurements in the two posts linked here.`
/** The words of `COMPARISON_METHOD` that link the agent rules on the page. */
export const COMPARISON_RULES_LINK = `my public agent rules`
export const COMPARISON_FIT = `If the subscription column covers what you need, use it.`

/** Lowercases the first letter, to splice a promise after a colon or a comma. */
function decapitalize(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1)
}

/** The rows of the comparison; `values` follow `COMPARISON_PRODUCTS`. */
export function comparisonRows(): ComparisonRow[] {
  return [
    { capability: `Writes code fast`, values: [`yes`, `yes`] },
    {
      capability: `Decides what to build, and what to leave out`,
      values: [`yes`, `partial`],
      note: `It builds what you ask for.`,
    },
    {
      capability: `Works to written rules and standards, reviewed every week`,
      values: [`yes`, `partial`],
      note: `A subscription follows only the rules you write for it.`,
    },
    {
      capability: `Sets up servers, deploys and backups, and keeps them running`,
      values: [`yes`, `no`],
    },
    {
      capability: `Someone answers for the result`,
      values: [`yes`, `no`],
      note: `${promise(`weekly-software`).title}, ${decapitalize(promise(`free-bugfixes`).title)}.`,
    },
    { capability: `Costs less`, values: [`no`, `yes`] },
  ]
}

export const BILL_ME_HEADING = `Will you just run Claude and bill me for it?`

/** The first paragraph of the answer, with ownership spliced from its promise. */
export function billMeAnswer(): string {
  const ownership = decapitalize(promise(`ownership`).desc).replace(/\.$/, ``)
  return `Partly, yes. AI agents type most of my code, and I say so openly. You pay for the result, not for my typing: on a fixed scope the price is fixed, and ${ownership} from day one.`
}

/**
 * The weekly review: Anton's own check of the code and the agents' sessions. A reviewer agent
 * checks every change; Anton does not.
 */
export const WEEKLY_AUDIT =
  `Every week I review the code and the agents' sessions: what slowed them down, what it cost and where money was wasted. Then I fix the causes, such as slow test runs or tests that fail at random.`

/** The review of every change, in one wording. */
export const REVIEW_LINE =
  `A separate reviewer agent checks every change, and sign-in, payments and secrets also get a security review.`

/** Anton's own tool that keeps the agents on task. */
export const RINGMASTER_LINE =
  `My own tool, Ringmaster, keeps the agents on task and their cost under control.`

/** How a change gets made, in order; the last step is the weekly promise. */
export function processSteps(): string[] {
  return [
    `A written spec before any code.`,
    `AI agents write the change, to my rules, style guides and standards.`,
    REVIEW_LINE,
    `Nothing reaches you until it passes that review.`,
    WEEKLY_AUDIT,
    RINGMASTER_LINE,
    firstSentence(promise(`weekly-software`).desc),
  ]
}

/**
 * Why the rules matter more than the tools, in Anton's words: he has vibe-coded, and without his
 * rules and definition of quality the result is mediocre and not maintainable.
 */
export const RULES_WHY =
  `The tools are not the hard part. I have vibe-coded too: without clear rules and a definition of quality, the result is mediocre and hard to maintain.`
/** Before the dotfiles link; the link text is the repository's name. */
export const RULES_LINE_BEFORE = `Mine are public in`
export const RULES_LINE_AFTER = `, so you can read exactly how I work.`
export const AI_PROVIDER_LINK = {
  href: `/how-i-work#faq-ai-and-your-code`,
  label: `Does my code go to an AI provider?`,
}

/** My own numbers, each with its limit, linked to the post it comes from. */
export interface AiFigure {
  value: string
  caption: string
  href: string
}

export const AI_FIGURES: AiFigure[] = [
  {
    value: `1,845`,
    caption:
      `pull requests merged in my first 30 days on Claude Code. Volume is not value, and much of the jump is not the model alone.`,
    href: `/blog/claude-code-vs-minimax-m3-30-days`,
  },
  {
    value: `13% vs 33%`,
    caption:
      `how often the cheaper and the stronger model passed their first review. Review is where a person still earns their fee.`,
    href: `/blog/opus-5-5-vs-sonnet-5-agent-costs`,
  },
]

export const BUILT_HEADING = `Already built it with AI?`
export const BUILT_BODY =
  `Good. Keep going if it works. When real users, payments or personal data arrive, a second pair of eyes before launch is worth it.`
/** What each of the two small first steps gives, by offer slug. */
export const BUILT_STEPS: { slug: string; line: string }[] = [
  {
    slug: `codebase-health-audit`,
    line: `I check what is solid, what is risky and what to fix first.`,
  },
  {
    slug: `strategy-call`,
    line: `One hour to talk through your next technical decision.`,
  },
]

export const SHIPPED_HEADING = `Shipped to production`
export const SHIPPED_INTRO =
  `An AI tool can write code. It can't point to products it shipped, saw acquired, or still runs.`
/** The projects shown, by `content/projects.ts` slug, with the mark each gets. */
export const SHIPPED: { slug: string; status: `live` | `outcome` }[] = [
  { slug: `smartlite`, status: `live` },
  { slug: `foodrazor`, status: `outcome` },
  { slug: `corecircle`, status: `outcome` },
]

export const QUESTIONS_HEADING = `Questions`

/** How hourly work is billed when AI agents do the typing, in Anton's words. */
export const HOURLY_AI_BILLING =
  `No. I bill only the hours I actually work on your project: setting the agents' tasks, checking their progress and reports, judging the quality, writing new rules, and calls. Once I hand the agents a batch of work, the timer stops, and it starts again only when they have finished and I am back on your project.`

/** One question of the page: also an item of its `FAQPage` JSON-LD, so the two never differ. */
export interface Faq {
  id: string
  q: string
  a: string
}

/** The page's questions, in the order it shows them. */
export function whyNotJustAiFaqs(): Faq[] {
  return [
    {
      id: `prompt-it-myself`,
      q: `Can't I just prompt an agent myself?`,
      a: `You can, and for a prototype you should. What takes years is knowing what to ask for, spotting the change that looks right but isn't, and keeping it running once people depend on it. That is the part you hire me for.`,
    },
    {
      id: `who-pays-for-ai`,
      q: `Who pays for the AI tools?`,
      a: `I do. My AI subscription is part of how I work, not a line on your invoice. If you would rather it ran on your company's own AI account, for example to keep your code under your own contract, I can work through that one.`,
    },
    {
      id: `hourly-while-ai-works`,
      q: `If you bill hourly, do I pay while the AI works?`,
      a: HOURLY_AI_BILLING,
    },
    {
      id: `take-it-from-here`,
      q: `I already built something with AI. Can you take it from here?`,
      a: `Yes. I start with a code audit, so you know what is solid, what is risky and what to fix before launch. Then you decide whether I continue, your team does, or you keep going on your own.`,
    },
    {
      id: `didnt-need-you`,
      q: `What if it turns out I didn't need you?`,
      a: `${promise(`refund`).desc} ${promise(`first-milestone`).desc}`,
    },
  ]
}

export const CLOSING_HEADING = `Not sure which you need?`
/** The band's promises: not the refund and first milestone, which the last answer already gives. */
export const CLOSING_PROMISES = [`ownership`, `free-bugfixes`]
/** The band's line: it points at the call, so the page shows it only when Book is on. */
export const CLOSING_LINE = `Tell me what you are building on a free 30-minute intro call.`
