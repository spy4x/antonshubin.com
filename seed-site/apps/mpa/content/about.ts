/**
 * The About page's words and facts, in English: the site speaks one language. What the page shares
 * with the home page (`BOOK_HREF`, `UPWORK_URL`, the proof figures) is read from `content/home.ts`.
 */
import { ROLE } from "./home.ts"

export const ABOUT_PATH = `/about`

/** The page's name: the `<h1>`, the breadcrumb's last item and the `ProfilePage` name. */
export const ABOUT_NAME = `About Anton Shubin`

/** The page's `<title>`: the name first, then the role. */
export const ABOUT_TITLE = `${ABOUT_NAME} — ${ROLE}`

export const LOCATION = `Singapore`
export const TIMEZONE_LABEL = `UTC+8`

/** The company Anton's invoices come from. */
export const COMPANY = {
  name: `NeatSoft PTE LTD`,
  country: `Singapore`,
  uen: `202300222R`,
  href: `https://neatsoft.dev`,
} as const

/** The meta description: only the facts a buyer checks after a name search. */
export const ABOUT_DESCRIPTION =
  `Software developer since 2010, freelancing since 2013, co-founder and CEO of ${COMPANY.name} in ${COMPANY.country}. Based in ${LOCATION}.`

export const ABOUT_LEAD =
  `I'm Anton. I've built software since 2010 and worked with clients directly since 2013. Today I build greenfield SaaS, solo or with a team of senior developers from my own pool, and cover full-stack, DevOps and architecture.`

/** One dated step of the career story. */
export interface AboutStep {
  /** The year column: a year, or a word for a step without one. */
  when: string
  text: string
}

/** The career in four dated steps, oldest first. */
export const ABOUT_STEPS: readonly AboutStep[] = [
  {
    when: `2010`,
    text:
      `I started as a software developer in an office job after university. I asked for more responsibility, got a team lead role, and learned fast how to lead a team.`,
  },
  {
    when: `2013`,
    text:
      `I went freelance and found clients from the US and the EU on Upwork. I could barely speak English on calls then, and learned on long daily calls with my first client. Clear, honest communication has shaped how I work ever since.`,
  },
  {
    when: `Later`,
    text:
      `Asking for more responsibility kept working: I led teams and took the system architect role in many SaaS startups.`,
  },
  {
    when: `Today`,
    text:
      `I'm co-founder and CEO of ${COMPANY.name} in ${COMPANY.country}, and clients can contract through it. I build SaaS for clients and my own open-source tools.`,
  },
]

/** The 2022 post the story is told from; linked as "the longer story". */
export const STORY_POST = `/blog/from-office-job-to-freelance-to-my-startups`

/** Anton's vlog channel, listed next to the work channel in his profiles. */
export const VLOG_URL = `https://www.youtube.com/@anton-shubin-live`

export const ABOUT_HOBBIES = `Outside work I ride enduro, ski and scuba dive`
export const ABOUT_TRAVEL = `travelled to more than 25 countries across Asia and Europe`

/** The line before the payment sentence: who invoices. */
export const INVOICE_NOTE =
  `Invoices are issued by ${COMPANY.name}, ${COMPANY.country} (UEN ${COMPANY.uen}), where I'm co-founder and CEO.`

/** The bank rails for a client outside the US; `/pay` shows only the US account's details. */
const INTERNATIONAL_BANK = `SWIFT, SEPA (EUR), Wise, Revolut or a Singapore account`

/** The payment methods as the page says them. */
export const PAYMENT_SENTENCE =
  `You can pay by card through Stripe, by US bank transfer (ACH or Fedwire) or in crypto. From outside the US: ${INTERNATIONAL_BANK}.`

/** The line under `/pay`'s US bank details. */
export const INTERNATIONAL_BANK_LINE =
  `Outside the US: ${INTERNATIONAL_BANK}. Ask and I send the details.`

/** The open-source finance tracker the page names. */
export const PURSEKIN = { slug: `pursekin`, name: `Pursekin` } as const
