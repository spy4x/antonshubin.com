/**
 * The SaaS architecture guide's words, the old website's, and its reading order: posts come from
 * the blog, projects, prices and the tool from their own modules.
 */
import type { PublicBlogPostSummary } from "@domain/blog"
import { postPath } from "../blog.ts"
import { DEFAULT_LANGUAGE } from "../languages.ts"
import { PROOF, requireOffer } from "./home.ts"
import { highlightProjects } from "./projects.ts"
import { TOOLS } from "./tools.ts"
import { firstSentence, projectLead, WORK_PATH, workHref } from "./work.ts"

export const SAAS_GUIDE_PATH = `/saas-architecture-guide`
export const SAAS_GUIDE_NAME = `SaaS Architecture Guide`
export const SAAS_GUIDE_TITLE = `${SAAS_GUIDE_NAME} — Anton Shubin`
export const SAAS_GUIDE_DESCRIPTION =
  `A reading order from idea to production: architecture, client projects with their outcomes, infrastructure and AI, with lessons from ${PROOF.projects} projects.`
export const SAAS_GUIDE_LEAD =
  `From idea to production, in reading order: what to read at each step and why, with lessons from ${PROOF.projects} projects.`

export const SAAS_GUIDE_CTA = {
  heading: `Need help with your architecture?`,
  line: `Book a free 30-minute intro call. No pitch, just advice.`,
}

/** The blog topic of step 1, as the imported posts carry it. */
const FOUNDERS_TOPIC = `For founders`

/** Posts of that topic the old site marked archived. The blog has no such mark, so they are named. */
const ARCHIVED_SLUGS = new Set([
  `from-office-job-to-freelance-to-my-startups`,
  `how-to-keep-sane-while-developing-saas-alone-part-1-mental-health`,
  `ship-it-today`,
])

/**
 * Step 4's posts, in reading order: those whose main subject is adding an LLM or MCP feature to a
 * product. The "AI and MCP" topic also holds posts that are not about product architecture, so a new
 * post needs its slug added here.
 */
const AI_SLUGS = [`mcp-server-for-your-saas`, `building-mcp-servers-with-deno`]

/** One thing to read: where it is and one line on why. */
export interface GuideLink {
  href: string
  label: string
  why: string
}

/** One step of the reading order. */
export interface GuideStep {
  id: string
  title: string
  intro: string
  links: GuideLink[]
}

function postLink({ slug, title, description }: PublicBlogPostSummary): GuideLink {
  return { href: postPath(slug), label: title, why: firstSentence(description) }
}

/** A service's page, named by its full title and the price `content/home.ts` asks for it. */
function offerLink(slug: string, title: string, why: string): GuideLink {
  return { href: `/catalog/${slug}`, label: `${title} (${requireOffer(slug).price})`, why }
}

/** The reading order over the blog's live `posts`. A post the blog lacks is left out. */
export function guideSteps(posts: readonly PublicBlogPostSummary[]): GuideStep[] {
  const own = posts.filter(({ language }) => language === DEFAULT_LANGUAGE)
  // Newest first, posts of one day by slug, as the old website ordered them.
  const founders = own
    .filter(({ topic, slug }) => topic === FOUNDERS_TOPIC && !ARCHIVED_SLUGS.has(slug))
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt) || a.slug.localeCompare(b.slug))
  const build = `zero-to-production-saas-mvp`
  const { name, job } = TOOLS.rostok
  return [
    {
      id: `decisions`,
      title: `Architecture decisions`,
      intro:
        `How to think about system architecture, choose the right stack, and design for scale from day one.`,
      links: [
        ...founders.map(postLink),
        offerLink(
          `codebase-health-audit`,
          `Code & Security Audit, With a Fix Roadmap`,
          `I check your app's code and security and say what to fix first, including apps built with Lovable, Supabase, Cursor or Claude Code.`,
        ),
      ],
    },
    {
      id: `projects`,
      title: `Building the MVP`,
      intro: `Going from napkin sketch to production. Real projects I've built.`,
      links: [
        ...highlightProjects().map((p) => ({
          href: workHref(p.slug),
          label: p.title,
          why: projectLead(p),
        })),
        { href: WORK_PATH, label: `All client work`, why: `` },
        offerLink(
          build,
          `SaaS MVP, From Idea to Production`,
          `I build your product from idea to a live app on servers you own. Backends, AI features and MCP servers are built the same way.`,
        ),
      ],
    },
    {
      id: `infrastructure`,
      title: `Infrastructure and cost`,
      intro:
        `Choose infrastructure from measured load, recovery needs, compliance, team capacity, and budget.`,
      links: [
        {
          href: `/infrastructure`,
          label: `How I run production`,
          why:
            `Repeatable deployment, observability, recovery, security, and cost control after launch.`,
        },
        {
          href: `/tools/rostok`,
          label: name,
          why: `${job.charAt(0).toUpperCase()}${job.slice(1)}.`,
        },
      ],
    },
    {
      id: `ai`,
      title: `AI integration`,
      intro: `Add LLM capabilities to your SaaS with production-grade architecture.`,
      links: [
        ...AI_SLUGS.flatMap((slug) => own.filter((post) => post.slug === slug)).map(postLink),
        offerLink(
          build,
          `AI integration and MCP servers, built under SaaS MVP`,
          `Custom MCP servers that let your AI assistant read, write and act inside your own tools — CRM, database, email, calendar, internal APIs — shipped as a self-hosted Docker image you own.`,
        ),
      ],
    },
  ]
}
