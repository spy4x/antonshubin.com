import type { JSX } from "preact"
import { RSS_PATH } from "../blog.ts"
import { NewsletterForm } from "../site.tsx"
import { useSite } from "../use-site.tsx"

const LINK =
  `inline-flex min-h-11 items-center rounded-control font-medium text-primary hover:underline`

/** The way from the top of a blog page to its signup, {@link NewsletterBand}. */
export function SubscribeLink(): JSX.Element {
  const { t } = useSite()
  return <a href="#newsletter" class={`${LINK} shrink-0`}>{t.t(`NewsletterForm.submit`)}</a>
}

/** The ways to follow the blog without giving an email address. */
export function FollowLinks(): JSX.Element {
  const { t } = useSite()
  return (
    <p class="flex flex-wrap gap-x-4 text-sm">
      <a href={RSS_PATH} class={LINK}>{t.t(`Blog.rss`)}</a>
      <a href="https://dev.to/anton_shubin_f26b3cb5a572" class={LINK}>{t.t(`Blog.devto`)}</a>
      <a href="https://www.youtube.com/@anton-shubin" class={LINK}>{t.t(`Blog.youtube`)}</a>
    </p>
  )
}

/**
 * The signup of the blog's index and of a post, with the other ways to follow beside email. Its
 * heading's id is an address other places link: the footer and the search go to
 * `/blog#newsletter-heading`, and an old post's text goes to `#post-news`.
 */
export function NewsletterBand(
  { id, ticket }: { id: `blog` | `post`; ticket?: string },
): JSX.Element {
  const { t } = useSite()
  const heading = id === `blog` ? `newsletter-heading` : `post-news`
  return (
    <section
      id="newsletter"
      aria-labelledby={heading}
      class="site-glow border-t border-subtle px-4 py-12 sm:px-6 lg:px-8 lg:py-16"
    >
      <div class="mx-auto flex w-full max-w-lg flex-col gap-4" data-e2e="blog-post-newsletter">
        <h2 id={heading} class="text-2xl font-semibold tracking-tight text-balance">
          {t.t(`Blog.newsTitle`)}
        </h2>
        <p class="text-muted text-pretty">{t.t(`Blog.newsLead`)}</p>
        <div class="max-w-md">
          <NewsletterForm id={id} ticket={ticket} />
        </div>
        <FollowLinks />
      </div>
    </section>
  )
}
