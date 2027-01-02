import type { JSX } from "preact"
import { IconStar } from "@spy4x/preact-icons"
import { ratedText, type Testimonial, WORDS } from "../content/home.ts"
import { TAP_AREA } from "./home-section.tsx"
import { NewTabHint } from "./new-tab-hint.tsx"

const SOURCE_LINK = `text-muted underline underline-offset-4 hover:text-foreground`

/** A review's star rating: five stars, filled to the rating, and the number. */
export function Rating({ value }: { value: number }): JSX.Element {
  const label = value.toFixed(1)
  return (
    <span data-rating={label} class="inline-flex items-center gap-1">
      {Array.from(
        { length: 5 },
        (_, i) => (
          <IconStar
            key={i}
            class="size-4 text-foreground"
            filled={i < Math.round(value)}
          />
        ),
      )}
      <span class="ms-1 text-sm font-semibold text-foreground">
        <span class="sr-only">{ratedText(label)}</span>
        <span aria-hidden="true">{label}</span>
      </span>
    </span>
  )
}

/**
 * One review excerpt: the rating and who wrote it ("<client> reviewed on Upwork") first, then the
 * excerpt, and the project it is about with its period, linked to its page. With no client name the
 * source reads "Reviewed on Upwork".
 */
export function TestimonialCard({ t }: { t: Testimonial }): JSX.Element {
  const { project } = t
  return (
    <figure class="flex flex-col rounded-xl border border-subtle bg-surface p-4">
      <p class="mb-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
        <Rating value={t.rating} />
        <span data-review-source>
          {project.client
            ? (
              <>
                {project.clientHref
                  ? (
                    <a
                      href={project.clientHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      class={`${SOURCE_LINK} whitespace-nowrap`}
                    >
                      {project.client}
                      <NewTabHint />
                    </a>
                  )
                  : project.client} {WORDS.reviewedOn}
              </>
            )
            : WORDS.reviewedOnCap}{" "}
          <a href={t.sourceHref} target="_blank" rel="noopener noreferrer" class={SOURCE_LINK}>
            {WORDS.upwork}
            <NewTabHint />
          </a>
        </span>
      </p>
      <blockquote class="mb-4 flex-1 text-base leading-relaxed">
        <p>"{t.excerpt}"</p>
      </blockquote>
      <figcaption class="text-sm">
        <a
          href={`/work/${project.slug}`}
          class={`${TAP_AREA} font-semibold underline decoration-border-strong underline-offset-4 hover:decoration-current`}
        >
          {project.title}
        </a>
        <span class="text-muted">{` · ${project.period}`}</span>
      </figcaption>
    </figure>
  )
}
