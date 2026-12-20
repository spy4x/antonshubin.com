import type { JSX } from "preact"
import { eventAttrs } from "../../content/analytics.ts"
import { CASE_WORDS, heroShot, stripTile } from "../../content/case-page.ts"
import {
  formatPeriod,
  type Project,
  projectScreenshots,
  projectShortName,
} from "../../content/projects.ts"
import type { Testimonial } from "../../content/testimonials.ts"
import { projectLead, WORK_PATH, workHref } from "../../content/work.ts"
import ImageGallery from "../../islands/image-gallery.tsx"
import { ClosingBand } from "../closing-band.tsx"
import { ARROW, TEXT_LINK } from "../home-section.tsx"
import { ProjectFactCard } from "../project-fact-card.tsx"
import { PullQuote } from "../project-reviews.tsx"

/** The promise the band shows when the project has no review of its own to quote. */
const BAND_PROMISE = `refund`

/** Splits a description on blank lines into paragraphs. */
function splitParagraphs(text: string): string[] {
  return text.split(/\n\n+/).map((p) => p.trim().replace(/\s+/g, ` `)).filter(Boolean)
}

/**
 * From 1024px no slide is wider than the hero and no screenshot taller, so the strip never
 * outgrows the page's main picture and a tall phone screen never towers over it. Every slide
 * keeps one width, since the library steps Previous and Next by the first slide's width; a
 * narrower picture and its caption sit centred in it. Slides snap to the row's start from 1024px:
 * several fit in the row, and centring one would make Next land past the next slide. The sizes
 * come from `stripTile()`; the CSP forbids a `style` attribute, so each size is a literal class,
 * keyed by its rem value (a size missing here leaves that bound off, and a test catches it).
 */
const TILE_CLASS = [
  `lg:items-start`,
  `lg:[&>li]:snap-start`,
  `lg:[&_figure]:items-center`,
  `lg:[&_figcaption]:text-center`,
  `lg:[&_figure>button]:w-fit`,
  `lg:[&_img]:w-auto`,
  `lg:[&_img]:max-w-full`,
].join(` `)

/** The slide's largest width (the hero's column) by `stripTile().width`, in rem. */
const TILE_WIDTH: Record<number, string> = {
  16: `lg:[&>li]:max-w-64`,
  33: `lg:[&>li]:max-w-132`,
}

/** The slide's largest height (the hero picture's) by `stripTile().height`, in rem. */
const TILE_HEIGHT: Record<number, string> = {
  20.51: `lg:[&_img]:max-h-[20.51rem]`,
  20.55: `lg:[&_img]:max-h-[20.55rem]`,
  21.55: `lg:[&_img]:max-h-[21.55rem]`,
  22.4: `lg:[&_img]:max-h-[22.4rem]`,
  34.37: `lg:[&_img]:max-h-[34.37rem]`,
  17.35: `lg:[&_img]:max-h-[17.35rem]`,
}

/**
 * The screenshots after the hero's first one, as the strip gallery (every image lazy; the counter
 * numbers each slide among all the screenshots), sized from 1024px by the hero. Nothing for a
 * project with one screenshot or none.
 */
export function CaseGallery({ project }: { project: Project }): JSX.Element | null {
  const rest = projectScreenshots(project).slice(1)
  if (rest.length === 0) return null
  const tile = stripTile(heroShot(project))
  return (
    <section aria-labelledby="project-screenshots" data-case-strip>
      <h2 id="project-screenshots" class="sr-only">{CASE_WORDS.screenshots}</h2>
      <ImageGallery
        images={rest}
        class={tile
          ? `${TILE_CLASS} ${TILE_WIDTH[tile.width] ?? ``} ${TILE_HEIGHT[tile.height] ?? ``}`
          : undefined}
      />
    </section>
  )
}

/** "What I built": the description's paragraphs, minus the sentence the lead already says. */
export function WhatIBuilt({ project }: { project: Project }): JSX.Element {
  const lead = projectLead(project)
  const all = splitParagraphs(project.description)
  const [first = ``, ...rest] = all
  const paragraphs = !first.startsWith(lead)
    ? all
    : first === lead
    ? (rest.length > 0 ? rest : all)
    : [first.slice(lead.length).trim(), ...rest]
  return (
    <section aria-labelledby="project-built">
      <h2 id="project-built" class="mb-4 text-2xl font-semibold">{CASE_WORDS.built}</h2>
      <div class="max-w-2xl space-y-4 leading-relaxed">
        {paragraphs.map((p, i) => (
          <p key={i} class={i === 0 ? `text-lg` : `text-base text-muted`}>{p}</p>
        ))}
      </div>
    </section>
  )
}

/**
 * "How it is built", the stack as a list, beside the fact card from 1024px; the card follows it at
 * 390px, so it is first on no screen.
 */
export function CaseBuilt(
  { project, scheduleUrl }: { project: Project; scheduleUrl?: string },
): JSX.Element {
  const tags = project.tags ?? []
  return (
    <div
      data-case-built
      class="grid gap-10 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:items-start"
    >
      {tags.length > 0
        ? (
          <section aria-labelledby="case-stack">
            <h2 id="case-stack" class="mb-4 text-2xl font-semibold">{CASE_WORDS.stack}</h2>
            <ul data-case-stack class="flex flex-wrap gap-2">
              {tags.map((tag) => (
                <li key={tag} class="rounded-md border border-subtle px-3 py-1 text-sm">{tag}</li>
              ))}
            </ul>
          </section>
        )
        : <div />}
      <ProjectFactCard project={project} scheduleUrl={scheduleUrl} />
    </div>
  )
}

/** "More client work": three cards and a link to every client project. */
export function CaseMore({ related }: { related: Project[] }): JSX.Element | null {
  if (related.length === 0) return null
  return (
    <section aria-labelledby="project-more-work">
      <h2 id="project-more-work" class="mb-4 text-2xl font-semibold">{CASE_WORDS.more}</h2>
      <ul class="grid gap-4 sm:grid-cols-3">
        {related.map((p) => (
          <li key={p.slug}>
            <a
              href={workHref(p.slug)}
              data-more-work={p.slug}
              class="block h-full rounded-xl border border-subtle bg-surface p-5 transition-colors hover:border-strong"
            >
              <h3 class="text-lg font-semibold">{p.title}</h3>
              <p class="mt-2 text-sm text-muted">{projectLead(p)}</p>
              {p.period && <p class="mt-3 text-sm text-muted">{formatPeriod(p.period)}</p>}
            </a>
          </li>
        ))}
      </ul>
      <a
        href={WORK_PATH}
        {...eventAttrs(`cta`, { place: `body`, target: WORK_PATH })}
        class={`mt-4 inline-flex min-h-11 items-center text-sm ${TEXT_LINK}`}
      >
        {CASE_WORDS.allWork}
        {ARROW}
      </a>
    </section>
  )
}

/**
 * The closing band: "Building something like {name}?" (a project sold as an audit built nothing,
 * so it has no heading), the project's own review above Book, or one promise when it has none,
 * then Book and How I work.
 */
export function CaseBand(
  { project, review, scheduleUrl }: {
    project: Project
    review?: Testimonial
    scheduleUrl?: string
  },
): JSX.Element {
  return (
    <ClosingBand
      heading={project.catalogSlug === `codebase-health-audit`
        ? undefined
        : CASE_WORDS.building(projectShortName(project))}
      scheduleUrl={scheduleUrl}
      item={project.slug}
      promiseIds={review ? [] : [BAND_PROMISE]}
      links={[{ href: `/how-i-work`, label: CASE_WORDS.howIWork }]}
    >
      {review && <PullQuote project={project} review={review} />}
    </ClosingBand>
  )
}
