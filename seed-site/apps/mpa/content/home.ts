/**
 * The home page's words and facts, in English: the site speaks one language. Only what `/` reads
 * lives here; the later pages add what they need.
 */

import type { BriefService } from "@domain/briefs"

/** Anton's Upwork profile, where "Hire me there" and "All reviews" go. */
export const UPWORK_URL = `https://www.upwork.com/freelancers/ashubin`

/** The profile's figures, as they are written on it. */
export const PROOF = {
  jobs: `80`,
  /** Upwork's jobs are only part of the career: "projects" is the whole of it. */
  projects: `80+`,
  topPercent: `Top 1%`,
  jobSuccess: `100%`,
  earned: `$300K+`,
  expertVetted: `Expert-Vetted`,
} as const

/** The five promises, in the order a project meets them. */
export interface PromiseItem {
  id: string
  title: string
  /** When the promise bites, in a project's own time: the timeline's label. */
  when: string
  desc: string
}

export const PROMISES: readonly PromiseItem[] = [
  {
    id: `ownership`,
    title: `You own everything from day one`,
    when: `Day one`,
    desc: `Code, accounts, servers and keys are in your name.`,
  },
  {
    id: `refund`,
    title: `Five-day refund`,
    when: `First 5 days`,
    desc:
      `If in the first five days you feel this is not working, tell me and I refund what you paid.`,
  },
  {
    id: `first-milestone`,
    title: `A small first milestone`,
    when: `Weeks 1–2`,
    desc:
      `We start with one or two weeks of work. If either of us wants to stop at the end of it, we stop — you keep everything built so far.`,
  },
  {
    id: `weekly-software`,
    title: `Weekly working software`,
    when: `Every week`,
    desc:
      `You see working software every week, with a short written update. Calls when they help, not on a schedule for its own sake.`,
  },
  {
    id: `free-bugfixes`,
    title: `Free bug fixes for 30 days`,
    when: `30 days after`,
    desc: `Bugs in what I delivered are fixed free for 30 days.`,
  },
]

/** Looks a promise up by id and throws on a typo, so a bad id fails the build, not a visitor. */
export function promise(id: string): PromiseItem {
  const found = PROMISES.find((item) => item.id === id)
  if (!found) throw new Error(`content/home.ts: no promise "${id}"`)
  return found
}

/** The ownership promise's title, lower-cased to sit mid-sentence. */
const OWNERSHIP = promise(`ownership`).title.replace(/^Y/, `y`)

/** The role Anton leads with: the Person's job title and the page's title. */
export const ROLE = `Senior Full-Stack Engineer & Tech Lead`

/** The home page's `<title>`: it names the site, so the frame adds nothing. */
export const HOME_TITLE = `Anton Shubin | ${ROLE}`

/** The H1's small line: who is talking. */
export const HOME_H1_NAME = `Anton Shubin, senior full-stack engineer and tech lead`

/** The H1's large line: what Anton takes on for a founder. */
export const HOME_H1_CLAIM = `I take the whole software side off your plate.`

/** The lead under the H1: the page, the Person JSON-LD and `llms.txt` quote it. */
export const HOME_LEAD =
  `Your technical partner from idea to revenue. I plan it with you, build it, run it, and hire and lead the team when you need one. You get honest advice, your money is spent like it's mine, and ${OWNERSHIP}.`

/** The lead with who says it, for the Person's description. */
export const HOME_INTRO = `I'm a senior full-stack engineer and tech lead. ${HOME_LEAD}`

/** The hero's line that the client deals with Anton himself. */
export const HOME_DIRECT = `You always talk to me directly.`

/** The hero's proof line: the Upwork figures. */
export function homeProofLine(): string {
  return `Upwork ${PROOF.expertVetted} · ${PROOF.jobSuccess} Job Success · ${PROOF.jobs} jobs · ${PROOF.earned} earned`
}

/** The meta description: the lead's shorter version, which a search result does not cut. */
export const HOME_DESCRIPTION =
  `Anton Shubin, your technical partner. I take the whole software side off your plate, from idea to revenue, and ${OWNERSHIP}.`

/** The hero video's YouTube id: a short from Anton's channel. */
export const HOME_VIDEO_ID = `Mnj1t6mfqvc`

/**
 * The video's words. The play link's name is the label, a full stop and `HOME_VIDEO_LENGTH`, and
 * it must contain the visible caption, so the two change together.
 */
export const HOME_VIDEO_LABEL = `Play a short from my YouTube channel`
export const HOME_VIDEO_CAPTION = `A short from my YouTube channel.`
/** The video's length and host, under the caption. */
export const HOME_VIDEO_LENGTH = `1 min · YouTube`

/** The short answer of the "Why not just use AI?" section. */
export const HOME_AI_ANSWER =
  `AI writes code. It doesn't own your product. It won't hire and lead your team, choose the cheapest way to run it, tell you when an idea won't pay off, or answer for the result. I do all of that, and AI agents write most of my code, to my rules and standards, with a weekly review of the code and the agents' work.`
export const HOME_AI_HEADING = `Why not just use AI?`
export const HOME_AI_PATH = `/why-not-just-ai`
export const HOME_AI_LINK_LABEL = `Hire a developer or just use AI? The full comparison`

/** The team offer under it: no price, the brief is the next step. */
export const HOME_TEAM_LINE =
  `Running a small team that already uses AI? I can set up the same workflow on your repositories: rules, standards, CI the agents don't wait on, and cost control.`
export const HOME_TEAM_LINK_LABEL = `Ask about a team set-up`

/** The one wording of the Book action and of the written-brief action on every page. */
export const BOOK_LABEL = `Book a free 30-minute call`
export const BRIEF_LABEL = `Send a written brief`

/** The booking page, and its written brief: where the brief actions of every page but the home go. */
export const BOOK_HREF = `/book`
export const BRIEF_HREF = `${BOOK_HREF}#brief`

/** The three promises named under the actions: the risk reducers a buyer weighs first. */
export const HERO_PROMISES = [`refund`, `first-milestone`, `ownership`].map((id) =>
  promise(id).title
)

/** The note under the proof line: where the figures come from. */
export const PROOF_NOTE = {
  text: `From my Upwork profile.`,
  href: UPWORK_URL,
  /** The day Anton read the public profile's figures. */
  checkedOn: `2026-09-26`,
}

/** One client project the home page shows. */
export interface HomeProject {
  slug: string
  title: string
  /** The card's picture, 16:10, with its pixel size. */
  card: { width: number; height: number; alt: string }
  outcome: string
  role: string
  period: string
}

/** The work cards: the outcome first, then who it was for. */
export const CASE_STUDIES: readonly HomeProject[] = [
  {
    slug: `smartlite`,
    title: `SmartLite`,
    card: { width: 720, height: 450, alt: `Dashboard with invented poles` },
    outcome: `Built solo in 3 months; about 200 lamp poles in production since 2024.`,
    role: `Full-stack (web app + backend + infrastructure)`,
    period: `2024–now`,
  },
  {
    slug: `foodrazor`,
    title: `FoodRazor`,
    card: { width: 720, height: 450, alt: `Screenshot 1 of 12` },
    outcome: `Scaled across 10 countries and hundreds of restaurants; acquired in 2023`,
    role: `Tech Lead`,
    period: `2018–2019`,
  },
  {
    slug: `corecircle`,
    title: `Corecircle`,
    card: { width: 208, height: 450, alt: `Feed` },
    outcome: `Scaled to 200K+ users; acquired in 2025`,
    role: `Tech Lead`,
    period: `2021`,
  },
]

/** The "Other client work:" line: the project slug and the name a visitor knows it by. */
export const ALSO_WORK = [
  { slug: `sogroya`, label: `Novo Nordisk` },
  { slug: `truth-or-dare`, label: `DareChat` },
]

/** One client review, an excerpt of what the client wrote on Upwork. */
export interface Testimonial {
  id: string
  /** The star rating the client gave, out of 5. */
  rating: number
  /** Verbatim pieces of the review, joined by ` … `. Never corrected. */
  excerpt: string
  /** The review on Upwork. */
  sourceHref: string
  project: { slug: string; title: string; period: string; client: string; clientHref?: string }
}

/** Three excerpts from three clients, each naming and linking its project. */
export const TESTIMONIALS: readonly Testimonial[] = [
  {
    id: `roley-1`,
    rating: 5,
    excerpt:
      `Anton was a terrific partner to me in developing an MVP of a web app I've been dreaming of for ages. … If you're looking for a fast, expert, transparent guide to help you bring a big idea to life, working with Anton is a great choice.`,
    sourceHref: `https://www.upwork.com/freelancers/~01bad246d7ab0effef?p=2080176994458406912`,
    project: {
      slug: `roley`,
      title: `Roley — Make a Movie!`,
      period: `2023–2025`,
      client: `Lila King`,
      clientHref: `https://www.linkedin.com/in/lila-king-66b94b`,
    },
  },
  {
    id: `gopingu-1`,
    rating: 5,
    excerpt:
      `He helped us to hire a team and takes care of our every need. His most amazing attribute is how he looks after our money like it is his own.`,
    sourceHref: `https://www.upwork.com/freelancers/~01bad246d7ab0effef?p=1155029502958256128`,
    project: {
      slug: `gopingu`,
      title: `GoPingu`,
      period: `2018`,
      client: `Peter Visser`,
      clientHref: `https://www.linkedin.com/in/peter-visser-04331820a/`,
    },
  },
  {
    id: `microwork-2`,
    rating: 5,
    excerpt:
      `Anton has been working with us as our Development Team Leader for over 6 months … He has brought order to chaos, he is a guy that can get things done, he can be trusted to always do his best, and his best is brilliant.`,
    sourceHref: `https://www.upwork.com/freelancers/~01bad246d7ab0effef?p=759040243289653248`,
    project: {
      slug: `microwork`,
      title: `Microwork`,
      period: `2015–2016`,
      client: `Andy Gough`,
      clientHref: `https://www.linkedin.com/in/andy-gough-bb262b55/`,
    },
  },
]

/** The two excerpts the About page shows: reviews the home page does not. */
export const ABOUT_TESTIMONIALS: readonly Testimonial[] = [
  {
    id: `corecircle-1`,
    rating: 5,
    excerpt:
      `A few months back, we were having major problems with the code that was implemented by our first back-end developer. … Anton helped us out and solved all of the problems we had.`,
    sourceHref: `https://www.upwork.com/freelancers/~01bad246d7ab0effef?p=1515677899159715840`,
    project: {
      slug: `corecircle`,
      title: `Corecircle`,
      period: `2021`,
      client: `Nastassia Ponomarenko`,
      clientHref: `https://www.linkedin.com/in/nastassia-ponomarenko/`,
    },
  },
  {
    id: `foodrazor-2`,
    rating: 5,
    excerpt:
      `Anton has helped our company build a world-class application, not only with his master class programming skills but also helping us find other amazing developers to join our team. … I highly recommend him and he is worth every cent.`,
    sourceHref: `https://www.upwork.com/freelancers/~01bad246d7ab0effef?p=1239899293513781248`,
    project: {
      slug: `foodrazor`,
      title: `FoodRazor`,
      period: `2018–2019`,
      client: `Michael Distel`,
      clientHref: `https://www.linkedin.com/in/michaeldistel/`,
    },
  },
]

/** One service on the home page: its short title, delivery time and price. */
export interface HomeOffer {
  slug: string
  shortTitle: string
  delivery: string
  price: string
}

/** The four services, in the order of the catalog, with their prices. */
export const OFFERS: readonly HomeOffer[] = [
  {
    slug: `strategy-call`,
    shortTitle: `Should I build this?`,
    delivery: `60 minutes`,
    price: `$150`,
  },
  {
    slug: `codebase-health-audit`,
    shortTitle: `Code & security audit`,
    delivery: `3 days`,
    price: `From $1,500`,
  },
  {
    slug: `zero-to-production-saas-mvp`,
    shortTitle: `SaaS MVP`,
    delivery: `From 3 weeks`,
    price: `From $8,000`,
  },
  {
    slug: `cto-advisory-retainer`,
    shortTitle: `Fractional CTO`,
    delivery: `Ongoing`,
    price: `$150/hour or from $3,000/month`,
  },
]

/** The service with this slug; throws on a typo, so a bad slug fails the build, not a visitor. */
export function requireOffer(slug: string): HomeOffer {
  const found = OFFERS.find((offer) => offer.slug === slug)
  if (!found) throw new Error(`content/home.ts: no offer "${slug}"`)
  return found
}

/**
 * The service a `?service=` value or a posted `service` field names, or `undefined` for anything
 * else: an unknown value is dropped, never echoed onto the page or into the mail.
 */
export function leadService(slug: unknown): BriefService | undefined {
  const found = OFFERS.find((offer) => offer.slug === slug)
  return found && { slug: found.slug, shortTitle: found.shortTitle }
}

/** How the work is priced, once. */
export const PRICING_RULE =
  `I work fixed price when the scope is fixed, and hourly for staff augmentation, code reviews, or when the work is open-ended.`

/** The small words the page's components print around the content above. */
export const WORDS = {
  newTab: `\u00a0(opens in a new tab)`,
  pricingFrom: `A price that says "from" gets a quote for your scope before any work starts.`,
  otherWork: `Other client work:`,
  nextStep: `Next step`,
  howTheseWork: `How these work`,
  foundOnUpwork: `Found me on Upwork?`,
  hireOnUpwork: `Hire me there`,
  videoTitle: `Anton Shubin: video`,
  watchOnYouTube: `Watch on YouTube`,
  upwork: `Upwork`,
  reviewedOn: `reviewed on`,
  reviewedOnCap: `Reviewed on`,
  source: `Source`,
  checked: `checked`,
} as const

/** A rating read aloud, such as "Rated 5.0 out of 5". */
export const ratedText = (label: string): string => `Rated ${label} out of 5`

/** The name of a note's source link: the linked domain, so two links to one address differ. */
export const sourceLabel = (hostname: string): string =>
  `${WORDS.source}: ${hostname}${WORDS.newTab}`
