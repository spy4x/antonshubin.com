/**
 * The How I work page's words, in English: the site speaks one language. What the page shares with
 * the home page (the promises, the prices, the pricing rule, the proof figures) is read from
 * `content/home.ts`.
 */
import { BRIEF_HREF, BRIEF_LABEL, PRICING_RULE, promise, PROMISES } from "./home.ts"

export const HOW_I_WORK_PATH = `/how-i-work`

/** The page's name: the `<h1>` and the breadcrumb's last item. */
export const HOW_I_WORK_NAME = `How I work`

/** The line under the `<h1>`. */
export const HOW_I_WORK_SUBTITLE = `What you can hold me to, in the order it happens.`

/** The page's `<title>`. */
export const HOW_I_WORK_TITLE = `How I work: five promises, pricing and FAQ — Anton Shubin`

/** Each promise as a noun phrase for the middle of a sentence, and why it matters to the client. */
const PROMISE_TEXT: Record<string, { phrase: string; why: string }> = {
  ownership: {
    phrase: `full ownership from day one`,
    why:
      `Your product is your asset. Nothing about how I work should get in the way of you taking it wherever you need it.`,
  },
  refund: {
    phrase: `a five-day refund`,
    why:
      `In fifteen years the few engagements that needed a refund all showed it within two or three days, so five days is a promise I can keep.`,
  },
  "first-milestone": {
    phrase: `a small first milestone`,
    why: `You don't have to commit to months of work before we know the collaboration is right.`,
  },
  "weekly-software": {
    phrase: `weekly working software`,
    why:
      `You always know where the project stands, without sitting through meetings that do not move it forward.`,
  },
  "free-bugfixes": {
    phrase: `free bug fixes for 30 days`,
    why:
      `I stand behind what I build. If something I shipped breaks, I fix it on my time, not yours.`,
  },
}

/** The reason under each promise of the timeline, by promise id. */
export const PROMISE_WHY: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(PROMISE_TEXT).map(([id, { why }]) => [id, why]),
)

/** The meta description and the card's second line: the five promises as phrases. */
export const HOW_I_WORK_DESCRIPTION = `My five promises: ${
  PROMISES.map(({ id }) => PROMISE_TEXT[id].phrase).join(`, `).replace(/, ([^,]*)$/, `, and $1`)
}.`

/** Who the work suits: the "A good fit" list. */
export const GOOD_FIT: readonly string[] = [
  `Greenfield SaaS on a modern, lightweight stack, built solo or with senior developers from my own pool.`,
  `A team that already exists and wants a senior tech lead alongside it.`,
  `Full-stack, DevOps and architecture from one person.`,
]

/** What Anton does not do yet: the "Not a fit yet" list. */
export const NOT_A_FIT: readonly string[] = [
  `Mobile apps. I don't build them yet, and I'm looking at Capacitor.`,
]

/** How hourly work is billed with AI agents. */
const HOURLY_WORK_RULE =
  `On hourly work I bill only the hours I spend on your project, never the time an AI agent runs on its own.`

/** Where the page links, as plain paths: those pages are not on this site yet. */
export const WHY_NOT_JUST_AI_PATH = `/why-not-just-ai`
export const RINGMASTER_PATH = `/tools/ringmaster`

/** The sentences of "How I use AI" that carry the page's claims about review. */
export const REVIEW_LINE =
  `A separate reviewer agent checks every change, and sign-in, payments and secrets also get a security review.`
export const WEEKLY_AUDIT =
  `Every week I review the code and the agents' sessions: what slowed them down, what it cost and where money was wasted. Then I fix the causes, such as slow test runs or tests that fail at random.`
export const RINGMASTER_LINE_BEFORE = `My own tool,`
export const RINGMASTER_LINE_AFTER = `, keeps the agents on task and their cost under control.`
export const WHY_NOT_JUST_AI_PROMPT = `Weighing this against an AI subscription?`
export const WHY_NOT_JUST_AI_LINK_LABEL = `Why not just use AI?`

/** One question: `id` is its anchor, `/how-i-work#faq-<id>`. `answer` is plain text. */
export interface Faq {
  id: string
  question: string
  answer: string
  link?: { href: string; label: string }
}

/**
 * The questions, newest information first and the fit question last. The page and its `FAQPage`
 * structured data read this one list.
 */
export const FAQS: readonly Faq[] = [
  {
    id: `who-does-the-work`,
    question: `Who does the work?`,
    answer:
      `I do. I build greenfield SaaS solo, or with a team I assemble for the project from my own pool of senior developers, and only seniors. I also join existing teams.`,
  },
  {
    id: `pricing`,
    question: `Do you work fixed price or hourly, and what happens when the scope changes?`,
    answer:
      `Both. ${PRICING_RULE} ${HOURLY_WORK_RULE} If the scope changes once we have started, you get a quote for the change before I start on it — no surprise costs.`,
    link: {
      href: `${WHY_NOT_JUST_AI_PATH}#faq-hourly-while-ai-works`,
      label: `How hourly billing works with AI`,
    },
  },
  {
    id: `ownership`,
    question: `Who owns the code, the accounts and the servers?`,
    answer: `You do. ${
      promise(`ownership`).desc
    } That is ${PROMISE_TEXT.ownership.phrase}, not something you get at the end.`,
  },
  {
    id: `existing-team`,
    question: `Do you work with clients who already have a development team?`,
    answer:
      `Yes, that is one of the most common ways I work. I join as a tech lead to set direction, review code and unblock the work, alongside your developers rather than instead of them.`,
  },
  {
    id: `mobile`,
    question: `Do you build mobile apps?`,
    answer:
      `Not yet, and I'm looking at Capacitor. I build the web app, the backend, the DevOps and the architecture, including the APIs a mobile app talks to.`,
  },
  {
    id: `no-clear-idea`,
    question: `What if I don't have a clear idea yet?`,
    answer:
      `Send me a paragraph about your idea or problem as a written brief and I will write back with 3 concrete architectural improvements. No cost, no pitch.`,
    link: { href: BRIEF_HREF, label: BRIEF_LABEL },
  },
  {
    id: `ai-and-your-code`,
    question: `Does my code go to an AI provider?`,
    answer:
      `Yes. I work with AI coding agents, so the code I work on is sent to an AI model provider. If your company has its own AI account, I can work through that one, so your code stays under your contract. If your policy rules out AI tools, tell me on the call and we agree how to handle it before any work starts.`,
  },
  {
    id: `not-a-good-fit`,
    question: `What if we start working together and it is not a good fit?`,
    answer: `That is exactly why I offer ${PROMISE_TEXT.refund.phrase}. ${
      promise(`refund`).desc
    } To ask for it, tell me by email or on Upwork, and I refund the full amount the same way you paid, within the week. There is also ${
      PROMISE_TEXT[`first-milestone`].phrase
    }. ${promise(`first-milestone`).desc}`,
  },
]
