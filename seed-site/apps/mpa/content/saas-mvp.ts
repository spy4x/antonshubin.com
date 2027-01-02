/**
 * The SaaS MVP service page's own words: the one page for hiring Anton to build a product. Prices
 * and the time come from `catalog.ts` and promises from `home.ts`; the page and its `FAQPage`
 * JSON-LD read this module. The questions Anton answers on `/how-i-work` too come from there, so
 * their wording stays in one place.
 */
import { catalogItem, priceLabel } from "./catalog.ts"
import { promise } from "./home.ts"
import { type Faq, FAQS } from "./how-i-work.ts"

export const SAAS_MVP_SLUG = `zero-to-production-saas-mvp`

/** The line above the H1: the phrase a buyer searches for. */
export const SAAS_MVP_EYEBROW = `SaaS MVP development`

/** Lower-cases the first letter, to sit mid-sentence. */
const decapitalize = (text: string) => text.charAt(0).toLowerCase() + text.slice(1)

/** The ownership promise as a clause: its title, decapitalized, then its `desc`. */
function ownershipClause(): string {
  const ownership = promise(`ownership`)
  return `${decapitalize(ownership.title)}. ${ownership.desc}`
}

/**
 * The page's lead under the H1: what I build and who owns it. No price or time, because the price
 * card right below says both.
 */
export function saasMvpLead(): string {
  return `I build SaaS MVPs on Seed, and ${ownershipClause()}`
}

/** The answer an engine can quote alone, for the meta description: cost, time and ownership. */
export function saasMvpAnswer(): string {
  const item = catalogItem(SAAS_MVP_SLUG)
  return `I build SaaS MVPs on Seed ${decapitalize(priceLabel(item))}, live ${
    decapitalize(item.delivery)
  }, and ${ownershipClause()}`
}

export const WHY_IT_COSTS_LESS_HEADING = `Why it costs less`

export const WHY_IT_COSTS_LESS =
  `Every product needs sign-in, teams, payments, emails, backups and a way to deploy. Built from scratch, that is weeks of work before your idea even starts. I keep those parts in Seed, with browser tests that run on every change. Your project starts from there, so the weeks you pay for go to your product, and because Seed is public, any developer you hire later can read how it works.`

/** One `/how-i-work` question by id, without its link: the page carries the brief twice already. */
function sharedFaq(id: string): Faq {
  const faq = FAQS.find((f) => f.id === id)
  if (!faq) throw new Error(`content/how-i-work.ts: no question "${id}"`)
  return { id: faq.id, question: faq.question, answer: faq.answer }
}

/**
 * The page's questions, last before the closing band. Cost, time, scope, refund and ownership are
 * left out: the lead, the price card, the scope and the band already answer them. Each answer's
 * first sentence stands alone.
 */
export function saasMvpFaqs(): Faq[] {
  return [
    sharedFaq(`who-does-the-work`),
    {
      id: `technical`,
      question: `Do I need to know anything technical?`,
      answer:
        `No. I explain every decision in plain words, with its cost and its trade-off, and you choose.`,
    },
    sharedFaq(`pricing`),
    {
      id: `another-developer`,
      question: `Can I hire another developer later?`,
      answer: `Yes. Seed is public and documented, so any TypeScript developer can pick it up. ${
        promise(`ownership`).desc
      }`,
    },
    sharedFaq(`ai-and-your-code`),
    sharedFaq(`no-clear-idea`),
  ]
}

export const SAAS_MVP_QUESTIONS_HEADING = `Questions before you book`
