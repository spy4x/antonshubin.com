import type { JSX } from "preact"
import { CaseFrame } from "../../components/case-frame/case-frame.tsx"
import { WhatIBuilt } from "../../components/case-frame/case-parts.tsx"
import { SameFounder } from "../../components/case-frame/same-founder.tsx"
import { ReviewSource } from "../../components/review-source.tsx"
import { Rating } from "../../components/testimonial-card.tsx"
import { type Project, projectScreenshots, requireProject } from "../../content/projects.ts"
import { projectTestimonials, type Testimonial } from "../../content/testimonials.ts"
import CaseScreenTour from "../../islands/case-screen-tour.tsx"
import { define } from "../../utils.ts"

/** The review that tells the story, word for word. */
const STORY_REVIEW = `corecircle-1`

const QUOTE = `text-lg leading-snug`

/** The story's heading. */
const STORY_HEADING = `When the app broke for its users`

/**
 * "When the app broke for its users": the client's review as the story, its paragraphs whole,
 * unedited and in order, so the review reads as one text (no label between its paragraphs). The
 * first says what was broken, the second what Anton did, side by side from 1024px; the rest closes
 * it.
 */
function Story({ project, review }: { project: Project; review: Testimonial }): JSX.Element {
  const [problem, fix, ...rest] = review.quote.split(/\n+/)
  return (
    <section data-case-story aria-labelledby="case-story">
      <h2 id="case-story" class="mb-4 text-2xl font-semibold">{STORY_HEADING}</h2>
      <figure data-project-reviews class="rounded-xl border border-subtle bg-surface p-6 sm:p-8">
        <div class="grid gap-8 lg:grid-cols-2">
          {[problem, fix].map((para, i) => (
            <blockquote key={i} cite={review.sourceHref} class={QUOTE}>
              <p>{para}</p>
            </blockquote>
          ))}
        </div>
        <blockquote
          cite={review.sourceHref}
          class="mt-8 max-w-2xl space-y-3 leading-relaxed"
        >
          {rest.map((para, i) => <p key={i}>{para}</p>)}
        </blockquote>
        <figcaption class="mt-6 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
          <Rating value={review.rating} />
          <ReviewSource project={project} href={review.sourceHref} />
        </figcaption>
      </figure>
    </section>
  )
}

/**
 * `/work/corecircle`: the review is the story, so the page opens on it. Then "What I built" with
 * the app's four screens as a tour, and a link to Connectful, the same founder's first product.
 * The screenshots are store graphics that already draw a phone, so the tour uses the plain frame.
 * The story replaces the hero picture, and the tour sits below the first screen, so no image on
 * the page loads with high priority.
 */
export default define.page(function CorecirclePage({ state }) {
  const project = requireProject(`corecircle`)
  // Only a review with a public source and permission is printed.
  const story = projectTestimonials(project.slug).find((t) => t.id === STORY_REVIEW)
  const label = `${project.title} screens`
  const steps = projectScreenshots(project).map((shot, i) => ({
    id: `corecircle-${i + 1}`,
    label: `Screen ${i + 1}`,
    image: { src: shot.src, alt: shot.alt, width: shot.width ?? 460, height: shot.height ?? 996 },
  }))
  return (
    <CaseFrame state={state} project={project} hero={null} ownReviews>
      {story && <Story project={project} review={story} />}
      <div class="space-y-8">
        <WhatIBuilt project={project} />
        <div class="mx-auto max-w-72 lg:mx-0 lg:max-w-[36rem]">
          <CaseScreenTour
            item="corecircle"
            steps={steps}
            frame="plain"
            label={label}
            numbered={false}
          />
        </div>
      </div>
      <SameFounder project={project} />
    </CaseFrame>
  )
})
