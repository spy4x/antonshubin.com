import { ABOUT_HEAD, ABOUT_UPDATED } from "./routes/[[lang]]/about.tsx"
import {
  WHY_NOT_JUST_AI_HEAD,
  WHY_NOT_JUST_AI_UPDATED,
} from "./routes/[[lang]]/why-not-just-ai.tsx"
import { HOW_I_WORK_HEAD, HOW_I_WORK_UPDATED } from "./routes/[[lang]]/how-i-work.tsx"
import { INFRASTRUCTURE_HEAD, INFRASTRUCTURE_UPDATED } from "./routes/[[lang]]/infrastructure.tsx"
import { HOME_UPDATED, homeHead } from "./routes/index.tsx"
import { BOOK_PATH, BOOK_UPDATED, bookHead } from "./content/book.ts"
import { catalogItems, catalogPath } from "./content/catalog.ts"
import { CATALOG_HEAD, CATALOG_PATH, CATALOG_UPDATED, serviceHead } from "./content/catalog-page.ts"
import { caseDescription, caseTitle } from "./content/case-page.ts"
import { requireProject } from "./content/projects.ts"
import { TOOL_PAGE_UPDATED, TOOL_PAGES, toolHead } from "./content/tool-page.ts"
import { WORK_UPDATED, workHead, workHref } from "./content/work.ts"
import { TOOLS_PATH, TOOLS_UPDATED, toolsHead } from "./content/tools-page.ts"
import { SAAS_GUIDE_HEAD, SAAS_GUIDE_UPDATED } from "./routes/[[lang]]/saas-architecture-guide.tsx"
import { PRIVACY_HEAD } from "./routes/[[lang]]/privacy.tsx"
import { SUBSCRIBE_UPDATED, subscribeHead } from "./subscribers.tsx"
import { siteEnglishText } from "@ui/site-text.ts"
import { FORM_ACTIONS } from "@ui/progressive.tsx"
import type { Translator } from "@spy4x/platform/universal/i18n"

/** A page's title and description. */
interface PageHead {
  title: string
  description: string
}

/** One public page, as `sitemap.xml` and `llms.txt` describe it. */
export interface SitePage {
  path: string
  /** The page's English `<title>`, taken from its head. */
  title: string
  /** The page's English meta description, taken from its head. */
  description: string
  /** The page's head in the language of `t`; only a page that is translated has one. */
  headIn?: (t: Translator<string>) => PageHead
  /**
   * The day the page's content last changed, `YYYY-MM-DD`: the sitemap's `lastmod`. Set by hand
   * when the content changes, never the build date: a date that changes on every deploy tells a
   * crawler nothing.
   */
  updated: string
  /**
   * The page is English at every language's address, such as a legal page, so only its English
   * address is listed. Every other page is listed once per language.
   */
  oneLanguage?: boolean
}

/**
 * A page entry from its head, so the title and description are written once, on the page. A
 * translated page passes its head function, a page that is English everywhere its English head.
 */
function sitePage(
  path: string,
  head: PageHead | ((t: Translator<string>) => PageHead),
  updated: string,
  oneLanguage?: boolean,
): SitePage {
  const headIn = typeof head === `function` ? head : undefined
  const { title, description } = headIn?.(siteEnglishText()) ?? head as PageHead
  return { path, title, description, headIn, updated, oneLanguage }
}

/** The head of the case page of the client project `slug`. */
function caseHead(slug: string): PageHead {
  const project = requireProject(slug)
  return { title: caseTitle(project), description: caseDescription(project) }
}

/**
 * The website's public pages, in the order a visitor meets them. It lives apart from `site.tsx`
 * because it reads every page's head, and every page imports `site.tsx`.
 */
export const SITE_PAGES: readonly SitePage[] = [
  sitePage(`/`, homeHead, HOME_UPDATED),
  sitePage(`/about`, ABOUT_HEAD, ABOUT_UPDATED, true),
  sitePage(
    `/why-not-just-ai`,
    WHY_NOT_JUST_AI_HEAD,
    WHY_NOT_JUST_AI_UPDATED,
    true,
  ),
  sitePage(`/work`, workHead(), WORK_UPDATED, true),
  sitePage(TOOLS_PATH, toolsHead(), TOOLS_UPDATED, true),
  ...TOOL_PAGES.map((slug) => sitePage(`/tools/${slug}`, toolHead(slug), TOOL_PAGE_UPDATED, true)),
  sitePage(workHref(`connectful`), caseHead(`connectful`), WORK_UPDATED, true),
  sitePage(workHref(`sogroya`), caseHead(`sogroya`), WORK_UPDATED, true),
  sitePage(workHref(`roley`), caseHead(`roley`), WORK_UPDATED, true),
  sitePage(workHref(`smartlite`), caseHead(`smartlite`), WORK_UPDATED, true),
  sitePage(workHref(`corecircle`), caseHead(`corecircle`), WORK_UPDATED, true),
  sitePage(workHref(`foodrazor`), caseHead(`foodrazor`), WORK_UPDATED, true),
  sitePage(workHref(`truth-or-dare`), caseHead(`truth-or-dare`), WORK_UPDATED, true),
  sitePage(workHref(`gopingu`), caseHead(`gopingu`), WORK_UPDATED, true),
  sitePage(workHref(`microwork`), caseHead(`microwork`), WORK_UPDATED, true),
  sitePage(workHref(`calltrack`), caseHead(`calltrack`), WORK_UPDATED, true),
  sitePage(workHref(`sajari`), caseHead(`sajari`), WORK_UPDATED, true),
  sitePage(workHref(`code-review`), caseHead(`code-review`), WORK_UPDATED, true),
  sitePage(BOOK_PATH, bookHead(true), BOOK_UPDATED, true),
  sitePage(CATALOG_PATH, CATALOG_HEAD, CATALOG_UPDATED, true),
  ...catalogItems.map(({ slug }) =>
    sitePage(catalogPath(slug), serviceHead(slug), CATALOG_UPDATED, true)
  ),
  sitePage(`/how-i-work`, HOW_I_WORK_HEAD, HOW_I_WORK_UPDATED, true),
  sitePage(`/infrastructure`, INFRASTRUCTURE_HEAD, INFRASTRUCTURE_UPDATED, true),
  sitePage(`/saas-architecture-guide`, SAAS_GUIDE_HEAD, SAAS_GUIDE_UPDATED, true),
  sitePage(`/subscribe`, subscribeHead, SUBSCRIBE_UPDATED),
  sitePage(`/privacy`, PRIVACY_HEAD, PRIVACY_HEAD.updated, true),
]

/**
 * The pages a visitor can open now: {@link SITE_PAGES} without the newsletter page while
 * subscriptions are off.
 */
export function livePages(flags: { newsletter: boolean }): readonly SitePage[] {
  return SITE_PAGES.filter(({ path }) => flags.newsletter || path !== FORM_ACTIONS.subscribe)
}
