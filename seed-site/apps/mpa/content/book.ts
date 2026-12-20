import { COMPANY } from "./about.ts"
import { BOOK_HREF, BOOK_LABEL, type Testimonial as CardTestimonial, UPWORK_URL } from "./home.ts"
import { formatPeriod, requireProject } from "./projects.ts"
import { TESTIMONIALS, visibleTestimonials } from "./testimonials.ts"

/** The booking page's address. */
export const BOOK_PATH = BOOK_HREF

/** The call, as the page and the catalog name it. */
export const INTRO_CALL = `free 30-minute intro call`

/** The booking page's heading while a scheduler is set. */
export const BOOK_HEADING = `Book a ${INTRO_CALL}`

/** The page's heading while no scheduler is set. */
export const CONTACT_HEADING = `Get in touch`

/** Where Anton answers on Telegram. */
export const TELEGRAM_URL = `https://t.me/spy4x`

/** The words on the one link that opens the scheduler outside the frame. */
export const NEW_TAB_LABEL = `Open the calendar in a new tab`

/** What happens when a visitor books: times in their time zone, and an email with an invite. */
export const BOOKING_FACTS =
  `You talk to me, not a salesperson. The calendar shows times in your own time zone. Once you book, you and I each get an email with a calendar invite and a cancel link; reply to it with anything you want to cover.`

/** The day the page's content last changed: the sitemap's `lastmod`. Change it with the content. */
export const BOOK_UPDATED = `2026-12-20`

/** The page's title and description: the old website's, in English only. */
export function bookHead(booking: boolean): { title: string; description: string } {
  const invoices = `Invoices via ${COMPANY.name}, ${COMPANY.country}.`
  return booking
    ? {
      title: `Contact Anton Shubin: ${BOOK_LABEL.replace(/^B/, `b`)}`,
      description:
        `Book a ${INTRO_CALL} with Anton Shubin, senior full-stack engineer and tech lead, or write by email or Telegram. ${invoices}`,
    }
    : {
      title: `Contact Anton Shubin`,
      description: `Write to Anton Shubin by email or Telegram. ${invoices}`,
    }
}

/** The one client review the page quotes, which neither the home page nor About shows. */
export const BOOK_TESTIMONIAL_ID = `connectful-2`

/** The page's quote, in the card's shape, from the review and its project. */
export function bookTestimonial(): CardTestimonial {
  const found = visibleTestimonials(TESTIMONIALS.filter(({ id }) => id === BOOK_TESTIMONIAL_ID))[0]
  if (!found) throw new Error(`content/book.ts: no visible testimonial "${BOOK_TESTIMONIAL_ID}"`)
  const project = requireProject(found.projectSlug)
  return {
    id: found.id,
    rating: found.rating,
    excerpt: found.excerpt,
    sourceHref: found.sourceHref ?? UPWORK_URL,
    project: {
      slug: project.slug,
      title: project.title,
      period: project.period ? formatPeriod(project.period) : ``,
      client: project.madeForName ?? ``,
      clientHref: project.madeForURL,
    },
  }
}
