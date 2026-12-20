import type { JSX } from "preact"
import { CASE_WORDS } from "../content/case-page.ts"
import type { Project } from "../content/projects.ts"
import type { Testimonial } from "../content/testimonials.ts"
import { ReviewSource } from "./review-source.tsx"
import { Rating } from "./testimonial-card.tsx"

/**
 * A project's client reviews, each in full on a card. Every review on a project page comes from
 * that project's one client, so when they also share a source link the attribution ("<client>
 * reviewed on Upwork") is printed once above the group and each card carries only its rating.
 * The period lives in the fact card, so it is not repeated under each review. The heading names
 * the client ("What Lila King said").
 */
export function ProjectReviews(
  { project, reviews }: { project: Project; reviews: Testimonial[] },
): JSX.Element | null {
  if (reviews.length === 0) return null
  const once = reviews.every((r) => r.sourceHref === reviews[0].sourceHref)
  return (
    <section data-project-reviews aria-labelledby="project-reviews">
      <h2 id="project-reviews" class="mb-2 text-2xl font-semibold">
        {CASE_WORDS.said(project.madeForName)}
      </h2>
      {once && (
        <p class="mb-4 text-sm text-muted">
          <ReviewSource project={project} href={reviews[0].sourceHref} />
        </p>
      )}
      <div class="space-y-4">
        {reviews.map((t) => (
          <figure key={t.id} class="rounded-xl border border-subtle bg-surface p-6">
            <figcaption class="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
              <Rating value={t.rating} />
              {!once && <ReviewSource project={project} href={t.sourceHref} />}
            </figcaption>
            <blockquote cite={t.sourceHref} class="max-w-2xl space-y-3 leading-relaxed">
              {t.quote.split(/\n+/).map((para, i) => <p key={i}>{para}</p>)}
            </blockquote>
          </figure>
        ))}
      </div>
    </section>
  )
}

/**
 * The pull quote above the closing band's Book: the first review's verbatim `excerpt`, with its
 * rating and source.
 */
export function PullQuote(
  { project, review }: { project: Project; review: Testimonial },
): JSX.Element {
  return (
    <figure data-pull-quote class="border-s-2 border-strong ps-6">
      <blockquote cite={review.sourceHref} class="max-w-2xl text-xl leading-snug">
        <p>“{review.excerpt}”</p>
      </blockquote>
      <figcaption class="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
        <Rating value={review.rating} />
        <ReviewSource project={project} href={review.sourceHref} />
      </figcaption>
    </figure>
  )
}
