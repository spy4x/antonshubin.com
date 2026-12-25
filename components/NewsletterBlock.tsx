import NewsletterForm from "../islands/NewsletterForm.tsx"
import { NEWSLETTER_HEADING, NEWSLETTER_LINE } from "../lib/blog.ts"
import { profile } from "../lib/profiles.ts"

/**
 * The newsletter ask itself: the topics as the promise, the form and the RSS
 * link (plus the YouTube channel link on `/blog` and `/blog/topic/<id>`).
 * Inside `NewsletterBlock` on `/blog`, and inside the closing band of every
 * post, under the author, as its one ask (#639). A successful signup counts
 * as `newsletter-signup`.
 */
export function NewsletterAsk(
  { showYoutube = false }: { showYoutube?: boolean } = {},
) {
  return (
    <div data-newsletter-ask>
      <p class="text-graphite">{NEWSLETTER_LINE}</p>
      <div class="mt-4">
        <NewsletterForm />
      </div>
      <p class="mt-4 text-sm flex flex-wrap gap-x-4 gap-y-2">
        <a
          href="/rss.xml"
          class="text-parchment underline underline-offset-4 hover:text-graphite"
        >
          Or follow the RSS feed
        </a>
        {showYoutube && (
          <a
            href={profile("youtube").href}
            class="text-parchment underline underline-offset-4 hover:text-graphite"
          >
            Videos on YouTube
          </a>
        )}
      </p>
    </div>
  )
}

/** The newsletter block of `/blog` and `/blog/topic/<id>` (#274, Mkt 5, #728): a heading over the ask. */
export function NewsletterBlock(
  { showYoutube = false, class: className = "mt-12 border-t border-rule pt-8" }:
    {
      showYoutube?: boolean
      class?: string
    } = {},
) {
  return (
    <section
      aria-labelledby="newsletter-heading"
      class={className}
    >
      <h2
        id="newsletter-heading"
        class="text-xl text-parchment mb-2 scroll-mt-4"
      >
        {NEWSLETTER_HEADING}
      </h2>
      <NewsletterAsk showYoutube={showYoutube} />
    </section>
  )
}
