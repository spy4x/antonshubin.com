import type { ComponentChildren } from "preact"
import NewsletterForm from "../islands/NewsletterForm.tsx"
import { NEWSLETTER_HEADING, NEWSLETTER_LINE } from "../lib/blog.ts"
import { profile } from "../lib/profiles.ts"

/** Keep Subscribe beside Writing, outside the breadcrumb on topics and posts. */
export function WritingHeader(
  { children, href }: {
    children: ComponentChildren
    href: "#newsletter" | "#newsletter-heading"
  },
) {
  return (
    <div class="flex items-start justify-between gap-4">
      {children}
      <a
        href={href}
        class="inline-flex min-h-11 items-center text-sm text-parchment underline underline-offset-4 hover:text-graphite"
      >
        Subscribe
      </a>
    </div>
  )
}

/** One signup and the other ways to follow, shared by Writing, topics and posts. */
export function NewsletterAsk() {
  return (
    <div data-newsletter-ask>
      <p class="text-graphite">{NEWSLETTER_LINE}</p>
      <div class="mt-4">
        <NewsletterForm />
      </div>
      <p class="mt-2 sm:mt-4 text-sm flex flex-wrap gap-x-4 sm:gap-y-2">
        {[
          ["/rss.xml", "RSS feed"],
          [profile("devto").href, "Follow on Dev.to"],
          [profile("youtube").href, "Videos on YouTube"],
        ].map(([href, label]) => (
          <a
            key={href}
            href={href}
            class="inline-flex min-h-11 sm:min-h-0 items-center text-parchment underline underline-offset-4 hover:text-graphite"
          >
            {label}
          </a>
        ))}
      </p>
    </div>
  )
}

/** The newsletter block of `/blog` and `/blog/topic/<id>` (#274, Mkt 5, #728): a heading over the ask. */
export function NewsletterBlock() {
  return (
    <section aria-labelledby="newsletter-heading">
      <h2
        id="newsletter-heading"
        class="text-xl text-parchment mb-2 scroll-mt-4"
      >
        {NEWSLETTER_HEADING}
      </h2>
      <NewsletterAsk />
    </section>
  )
}
