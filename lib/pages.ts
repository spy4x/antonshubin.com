/**
 * The site's core pages (#293, #192): the one list behind two things that
 * used to keep their own copy. `lib/cache-control.ts` builds `CORE_PAGES`
 * (the core-page cache tier) from it and `routes/sitemap.xml.ts` builds its
 * static entries from it. A page added here is in both.
 *
 * Dynamic pages (`/blog/<slug>`, `/work/<slug>`, ...) are not listed: their
 * routes generate them from `lib/data.ts`, `lib/catalog.ts` and
 * `lib/tools.ts`.
 */

export type PageSurface = "sitemap" | "edge"

export interface CorePage {
  path: string
  /** Sitemap priority. */
  priority: string
  /** Sitemap change frequency. */
  changefreq: "weekly" | "monthly"
  /**
   * Surfaces this page is deliberately left out of, with the reason at the
   * entry. Everything else is in both.
   */
  notIn?: readonly PageSurface[]
  /** Label and summary for the site search index (`lib/search-index.ts`). */
  search?: {
    title: string
    description: string
    keywords?: string[]
  }
}

export const corePages: readonly CorePage[] = [
  {
    path: "/",
    priority: "1.0",
    changefreq: "weekly",
    search: {
      title: "Home",
      description:
        "Senior full-stack engineer and tech lead taking the software side off a founder's plate.",
      keywords: ["anton shubin", "freelance", "neatsoft", "portfolio"],
    },
  },
  {
    path: "/catalog",
    priority: "0.9",
    changefreq: "weekly",
    search: {
      title: "Services & prices",
      description:
        "Fixed-price and hourly offers: strategy session, code & security audit, SaaS MVP, and fractional CTO.",
      keywords: ["pricing", "price", "cost", "quote", "hire", "services"],
    },
  },
  {
    path: "/how-i-work",
    priority: "0.8",
    changefreq: "monthly",
    search: {
      title: "How I work",
      description:
        "Process, guarantees, communication, AI agent workflow, and frequently asked questions.",
      keywords: ["process", "faq", "workflow", "terms", "guarantee"],
    },
  },
  {
    path: "/why-not-just-ai",
    priority: "0.8",
    changefreq: "monthly",
    search: {
      title: "Why not just AI?",
      description:
        "What changes when a senior engineer leads AI coding agents instead of prompting alone.",
      keywords: ["ai", "lovable", "cursor", "claude code", "comparison"],
    },
  },
  {
    path: "/about",
    priority: "0.8",
    changefreq: "monthly",
    search: {
      title: "About Anton Shubin",
      description:
        "Background, Upwork track record, NeatSoft PTE LTD, and how I build software.",
      keywords: ["bio", "singapore", "upwork", "neatsoft", "experience"],
    },
  },
  {
    path: "/book",
    priority: "0.7",
    changefreq: "monthly",
    search: {
      title: "Contact & book a call",
      description: "Book a free 30-minute intro call or send a written brief.",
      keywords: ["book", "call", "contact", "brief", "schedule", "meeting"],
    },
  },
  {
    path: "/work",
    priority: "0.8",
    changefreq: "monthly",
    search: {
      title: "Client work & case studies",
      description:
        "Client projects, outcomes, reviews and technical case studies.",
      keywords: ["portfolio", "projects", "case studies", "clients"],
    },
  },
  {
    path: "/tools",
    priority: "0.8",
    changefreq: "weekly",
    // Versions, stars and CI status refresh hourly (`lib/tools-live.ts`), so
    // `cacheControlFor()` gives the hub and every tool page a one-hour tier.
    notIn: ["edge"],
    search: {
      title: "Open-source tools",
      description:
        "Libraries, self-hosted services, CLIs and starter kits I build and run.",
      keywords: ["open source", "github", "oss", "libraries", "self-hosting"],
    },
  },
  {
    path: "/blog",
    priority: "0.8",
    changefreq: "weekly",
    search: {
      title: "Writing",
      description:
        "Notes on SaaS architecture, AI agents, self-hosting, developer craft and mistakes.",
      keywords: ["blog", "articles", "posts", "newsletter", "essays"],
    },
  },
  {
    path: "/infrastructure",
    priority: "0.7",
    changefreq: "monthly",
    search: {
      title: "Infrastructure",
      description:
        "The Hetzner servers, self-hosted services, monitoring and backups running my stack.",
      keywords: ["hetzner", "self-hosting", "docker", "traefik", "devops"],
    },
  },
  {
    path: "/saas-architecture-guide",
    priority: "0.9",
    changefreq: "monthly",
    search: {
      title: "SaaS architecture guide",
      description:
        "Practical guide to building and self-hosting a production SaaS application.",
      keywords: ["architecture", "guide", "saas", "database", "deployment"],
    },
  },
  {
    path: "/hackathons",
    priority: "0.7",
    changefreq: "monthly",
  },
  { path: "/privacy", priority: "0.3", changefreq: "monthly" },
  {
    path: "/pay",
    priority: "0.1",
    changefreq: "monthly",
    // Payment details for a client who already asked for them, not a page to
    // send search traffic to.
    notIn: ["sitemap"],
  },
]

/** The pages in `surface`: every core page not listed under `notIn`. */
export function pagesFor(surface: PageSurface): CorePage[] {
  return corePages.filter((p) => !p.notIn?.includes(surface))
}
