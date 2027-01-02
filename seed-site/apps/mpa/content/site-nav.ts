/** The links and words of the header and the footer on every page, as the old site words them. */
import { BLOG_PATH, RSS_PATH } from "../blog.ts"
import { TELEGRAM_URL } from "./book.ts"
import { BOOK_HREF, BOOK_LABEL, BRIEF_HREF, BRIEF_LABEL, UPWORK_URL } from "./home.ts"
import { WHY_NOT_JUST_AI_PATH } from "./why-not-just-ai.ts"

/** The way to reach Anton: the booking page while a call can be booked, else the written brief. */
export function contactLink(canBook: boolean) {
  return canBook
    ? { event: `book`, href: BOOK_HREF, label: BOOK_LABEL }
    : { event: `brief`, href: BRIEF_HREF, label: BRIEF_LABEL }
}

/**
 * The header's links before Contact. `sheetOnly` ones show in the phone menu alone: the wide
 * screen's row reaches Home by the name and the other two by the footer.
 */
export const NAV_LINKS = [
  { label: `Home`, href: `/`, sheetOnly: true },
  { label: `About`, href: `/about`, sheetOnly: true },
  { label: `Work`, href: `/work` },
  { label: `Services`, href: `/catalog` },
  { label: `Writing`, href: BLOG_PATH },
  { label: `Tools`, href: `/tools` },
  { label: `How I work`, href: `/how-i-work` },
  { label: `Infrastructure`, href: `/infrastructure`, sheetOnly: true },
] as const

/** The footer's "Site" column. */
export const FOOTER_SITE_LINKS = [
  { label: `Work`, href: `/work` },
  { label: `Services`, href: `/catalog` },
  { label: `Writing`, href: BLOG_PATH },
  { label: `Subscribe`, href: `${BLOG_PATH}#newsletter-heading` },
  { label: `Tools`, href: `/tools` },
  { label: `How I work`, href: `/how-i-work` },
  { label: `Infrastructure`, href: `/infrastructure` },
  { label: `About`, href: `/about` },
  { label: `Why not just AI?`, href: WHY_NOT_JUST_AI_PATH },
  { label: `Privacy`, href: `/privacy` },
]

export const EMAIL_HREF = `mailto:hi@antonshubin.com`

/** The footer's own "Contact" links, before any the operator adds in the admin app. */
export function footerContactLinks(canBook: boolean) {
  const { label, href } = contactLink(canBook)
  return [
    { label, href },
    { label: `Email`, href: EMAIL_HREF },
    { label: `Telegram`, href: TELEGRAM_URL, external: true },
  ]
}

export const GITHUB_URL = `https://github.com/spy4x`
export const LINKEDIN_URL = `https://www.linkedin.com/in/anton-shubin`

/** The footer's "Elsewhere" column: Anton's own profiles. */
export const FOOTER_PROFILE_LINKS = [
  { label: `GitHub`, href: GITHUB_URL },
  { label: `LinkedIn`, href: LINKEDIN_URL },
  { label: `Dev.to`, href: `https://dev.to/anton_shubin_f26b3cb5a572` },
  { label: `YouTube`, href: `https://www.youtube.com/@anton-shubin` },
  { label: `Upwork`, href: UPWORK_URL },
  { label: `X`, href: `https://x.com/spy4x` },
].map((link) => ({ ...link, external: true }))

/** The footer's "For machines" column: files, the same in every language. */
export const FOOTER_MACHINE_LINKS = [
  { label: `RSS`, href: RSS_PATH },
  { label: `llms.txt`, href: `/llms.txt` },
  { label: `sitemap.xml`, href: `/sitemap.xml` },
]
