/**
 * Each core page's meta description, keyed by path. The page's route puts it in
 * the head and site search (`lib/search-index.ts`) shows it under the result, so
 * the two cannot drift.
 */
import { aboutDescription } from "./about.ts"
import { catalogItems, INTRO_CALL, priceLabel } from "./catalog.ts"
import { COMPANY } from "./company.ts"
import { LOCATION, SCHEDULE_URL } from "./config.ts"
import { ROLE } from "./head.ts"
import { HOME_DESCRIPTION } from "./home.ts"
import { howIWorkDescription } from "./how-i-work.ts"
import { metaDescription } from "./llms.ts"
import { proof } from "./proof.ts"
import { WHY_NOT_JUST_AI_DESCRIPTION } from "./why-not-just-ai.ts"
import { workDescription } from "./work.ts"

const BOOK_CONTACT =
  `Anton Shubin, senior full-stack engineer and tech lead, or write by email or Telegram. Invoices via ${COMPANY.name}, ${COMPANY.country}.`

export const PAGE_DESCRIPTIONS = {
  "/": HOME_DESCRIPTION,
  "/catalog": `Prices: ${
    catalogItems.map((i) => `${i.shortTitle} (${priceLabel(i)})`).join(", ")
  }.`,
  "/how-i-work": howIWorkDescription(),
  "/why-not-just-ai": WHY_NOT_JUST_AI_DESCRIPTION,
  "/about": aboutDescription(LOCATION),
  "/book": SCHEDULE_URL
    ? `Book a ${INTRO_CALL} with ${BOOK_CONTACT}`
    : `Send a written brief to ${BOOK_CONTACT}`,
  "/work": metaDescription(workDescription(ROLE)),
  "/tools":
    "Tools Anton Shubin builds and uses in his own work: libraries, services and apps, each with its status.",
  "/blog":
    "Anton Shubin writes about decisions for founders, developer craft, AI and MCP, self-hosting, and his own mistakes, from the work and the tools he builds.",
  "/infrastructure":
    "How Anton runs production: Docker Compose behind Traefik, Authelia sign-in, restic backups, Gatus checks and self-hosted CI, with the live services linked.",
  "/saas-architecture-guide":
    `A reading order from idea to production: architecture, client projects with their outcomes, infrastructure and AI, with lessons from ${
      proof("projects")
    } projects.`,
} as const satisfies Record<string, string>
