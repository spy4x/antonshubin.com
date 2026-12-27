import { Fragment } from "preact"
import type { ComponentChildren, JSX } from "preact"
import { StatusMark } from "@spy4x/preact-ui/status-mark"
import { Band } from "../../components/band.tsx"
import { CardPicture } from "../../components/card-picture.tsx"
import { ClosingBand } from "../../components/closing-band.tsx"
import { ARROW, TEXT_LINK } from "../../components/home-section.tsx"
import { NewTabHint } from "../../components/new-tab-hint.tsx"
import { ReviewSource } from "../../components/review-source.tsx"
import { AUTHOR_URL } from "../../brand.ts"
import { eventAttrs } from "../../content/analytics.ts"
import { ROLE } from "../../content/home.ts"
import { SITE_JSON_LD } from "../../content/home-json-ld.ts"
import { formatPeriod, type Project } from "../../content/projects.ts"
import { projectTestimonials, reviewHref } from "../../content/testimonials.ts"
import {
  type ArchiveEntry,
  archiveFrame,
  clientWork,
  clientWorkInOrder,
  firstSentence,
  formatYearSpan,
  hiredAgainSlugs,
  projectLead,
  projectStatus,
  repeatClientsSegments,
  WORK_PATH,
  WORK_WORDS,
  workHead,
  workHref,
  workScopeLine,
  yearSpan,
} from "../../content/work.ts"
import { PERSON_JSON_LD, siteBreadcrumbsJsonLd, SiteFrame } from "../../site.tsx"
import { define } from "../../utils.ts"

const TITLE_LINK = `underline decoration-border-strong underline-offset-4 hover:decoration-current`

/**
 * The `CollectionPage` and its `ItemList`: every client project in page order, each pointing at
 * the project node its own page declares. No `Review` or rating: those are the clients' words on
 * Upwork, and self-served review markup is not eligible.
 */
function workJsonLd(
  list: readonly Project[],
  canonical: string,
  title: string,
  description: string,
): unknown[] {
  const person = { "@id": PERSON_JSON_LD["@id"] }
  return [
    {
      "@context": `https://schema.org`,
      "@type": `CollectionPage`,
      "@id": `${canonical}#page`,
      "url": canonical,
      "name": title,
      "description": description,
      "isPartOf": { "@id": `${AUTHOR_URL}/#website` },
      "about": person,
      "author": person,
      "breadcrumb": { "@id": `${canonical}#breadcrumb` },
      "mainEntity": { "@id": `${canonical}#list` },
    },
    {
      "@context": `https://schema.org`,
      "@type": `ItemList`,
      "@id": `${canonical}#list`,
      "numberOfItems": list.length,
      "itemListOrder": `https://schema.org/ItemListUnordered`,
      "itemListElement": list.map((p, i) => ({
        "@type": `ListItem`,
        "position": i + 1,
        "url": `${AUTHOR_URL}${workHref(p.slug)}`,
        "name": p.title,
        "item": { "@id": `${AUTHOR_URL}${workHref(p.slug)}#project` },
      })),
    },
  ]
}

/**
 * One line of facts, in the fact card's order: client, period, role, status, and "Hired again"
 * where a client came back. `period: false` leaves the period out: the archive shows it in its
 * own column.
 */
function MetaLine(
  { project, hiredAgain, period = true }: {
    project: Project
    hiredAgain: boolean
    period?: boolean
  },
): JSX.Element {
  const status = projectStatus(project)
  const parts: ComponentChildren[] = [
    project.madeForName,
    period && project.period && (
      <span key="period" data-project-period>{formatPeriod(project.period)}</span>
    ),
    project.role,
    status && <StatusMark key="status" status={status} />,
    hiredAgain && <span key="hired" data-hired-again>{WORK_WORDS.hiredAgain}</span>,
  ].filter(Boolean)
  return (
    <p class="text-sm text-muted">
      {parts.map((part, i) => (
        <Fragment key={i}>
          {i > 0 && <span aria-hidden="true" class="mx-2">·</span>}
          {part}
        </Fragment>
      ))}
    </p>
  )
}

/** A review excerpt with who wrote it and where. */
function Excerpt(
  { project, excerpt, href, class: className = `` }: {
    project: Project
    excerpt: string
    href?: string
    class?: string
  },
): JSX.Element {
  return (
    <figure class={`border-s-2 border-strong ps-3 text-sm ${className}`}>
      <blockquote class="inline italic">“{excerpt}”</blockquote>
      <figcaption class="inline text-muted">
        {WORK_WORDS.dash}
        <ReviewSource project={project} href={href ?? reviewHref(project.slug)} />
      </figcaption>
    </figure>
  )
}

/** A project's name as its one link, stretched over the whole card or row. */
function ProjectLink({ project, class: className }: { project: Project; class: string }) {
  return (
    <a
      href={workHref(project.slug)}
      data-work-link={project.slug}
      {...eventAttrs(`cta`, { place: `body`, target: workHref(project.slug) })}
      class={`${TITLE_LINK} after:absolute after:inset-0 ${className}`}
    >
      {project.title}
    </a>
  )
}

/**
 * A highlight card, a small version of the project page: picture, logo beside the name, the
 * facts line, the outcome, one review excerpt where the project has one, and the stack. The name
 * is the card's one link; the review's own links sit above it.
 */
function HighlightCard(
  { project, review, eager, hiredAgain }: {
    project: Project
    review?: ArchiveEntry[`review`]
    eager: boolean
    hiredAgain: boolean
  },
): JSX.Element {
  return (
    <li
      data-highlight={project.slug}
      class="relative flex flex-col overflow-hidden rounded-xl border border-subtle bg-background transition-colors focus-within:border-strong hover:border-strong"
    >
      <CardPicture project={project} eager={eager} />
      <div class="flex flex-1 flex-col gap-3 p-4">
        <h3 class="flex items-center gap-3 text-xl font-semibold">
          {project.logoImageURL && (
            <img
              src={project.logoImageURL}
              alt=""
              aria-hidden="true"
              width={28}
              height={28}
              loading="lazy"
              class={`size-7 shrink-0 object-contain ${
                project.logoPlate ? `rounded bg-white p-1` : ``
              }${project.logoOnDark ? `rounded bg-foreground p-1 dark:bg-transparent` : ``}`}
            />
          )}
          <ProjectLink project={project} class="after:rounded-xl" />
        </h3>
        <MetaLine project={project} hiredAgain={hiredAgain} />
        <p data-project-lead class="text-lg leading-snug">{projectLead(project)}</p>
        {review && (
          <Excerpt
            project={project}
            excerpt={review.excerpt}
            href={review.sourceHref}
            class="relative z-10"
          />
        )}
        {project.tags && project.tags.length > 0 && (
          <p data-stack class="mt-auto pt-1 text-xs text-muted">{project.tags.join(` · `)}</p>
        )}
      </div>
    </li>
  )
}

/**
 * One archive row: the period in its own column from 768px, the name as the row's link, the
 * facts line, one sentence, the first review's excerpt and the company's later outcome. The
 * excerpt's and the outcome's own links sit above the name's stretched link.
 */
function ArchiveRow(
  { entry, hiredAgain }: { entry: ArchiveEntry; hiredAgain: boolean },
): JSX.Element {
  const { project, review } = entry
  return (
    <li
      data-archive-row={project.slug}
      class="relative border-t border-subtle py-4 first:border-t-0 md:grid md:grid-cols-[8rem_minmax(0,1fr)] md:gap-6"
    >
      <p class="mb-1 text-sm text-muted md:mb-0 md:pt-1">
        {project.period && <span data-project-period>{formatPeriod(project.period)}</span>}
      </p>
      <div>
        <h3 class="text-lg font-semibold">
          <ProjectLink project={project} class="" />
        </h3>
        <div class="mt-1">
          <MetaLine project={project} hiredAgain={hiredAgain} period={false} />
        </div>
        <p class="mt-2 text-sm leading-relaxed text-muted">
          {firstSentence(project.description)}
        </p>
        {review && (
          <Excerpt
            project={project}
            excerpt={review.excerpt}
            href={review.sourceHref}
            class="relative z-10 mt-3"
          />
        )}
        {project.companyOutcome && (
          <p data-company-outcome class="relative z-10 mt-3 text-sm text-muted">
            {WORK_WORDS.company}
            {` `}
            <a
              href={project.companyOutcome.href}
              target="_blank"
              rel="noopener noreferrer"
              class="underline underline-offset-4 hover:text-foreground"
            >
              {project.companyOutcome.text}
              <NewTabHint />
            </a>.
          </p>
        )}
      </div>
    </li>
  )
}

/** The repeat-clients line, with every project it names linked to its page. */
function RepeatClientsLead(): JSX.Element {
  return (
    <p data-repeat-clients class="max-w-2xl text-xl leading-snug text-pretty">
      {repeatClientsSegments().map((s, i) =>
        s.slug ? <a key={i} href={workHref(s.slug)} class={TEXT_LINK}>{s.text}</a> : s.text
      )}
    </p>
  )
}

/**
 * The client work index: who hired Anton again, six highlight cards, then every earlier project
 * in a dated archive. The data lives in `content/work.ts`; the page needs no JavaScript.
 */
export default define.page(function Work({ state }) {
  const { highlights, archive } = clientWork()
  const all = clientWorkInOrder({ highlights, archive })
  const hiredAgain = new Set(hiredAgainSlugs())
  const origin = state.webAppOrigin
  const { title, description } = workHead()
  const head = {
    title,
    description,
    ogType: `website` as const,
    image: { url: `${origin}/img/og/work.png`, alt: title, width: 1200, height: 630 },
    jsonLd: [
      ...SITE_JSON_LD,
      ...workJsonLd(all, `${origin}${WORK_PATH}`, title, description),
      siteBreadcrumbsJsonLd(origin, WORK_PATH, WORK_WORDS.crumb),
    ],
  }
  return (
    <SiteFrame state={state} path={WORK_PATH} head={head}>
      <Band labelledBy="work-heading">
        <h1 id="work-heading" class="mb-4 text-3xl font-semibold sm:text-4xl">
          {WORK_WORDS.heading}
        </h1>
        <RepeatClientsLead />
        <p data-work-scope class="mt-3 text-sm text-muted">
          {workScopeLine(ROLE, { highlights, archive })}
        </p>
      </Band>
      <Band tone="alt" labelledBy="work-highlights">
        <div data-projects-section="highlights">
          <h2 id="work-highlights" class="mb-6 text-2xl font-semibold">{WORK_WORDS.highlights}</h2>
          <ul class="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
            {highlights.map((project, i) => (
              <HighlightCard
                key={project.slug}
                project={project}
                review={projectTestimonials(project.slug)[0]}
                eager={i === 0}
                hiredAgain={hiredAgain.has(project.slug)}
              />
            ))}
          </ul>
        </div>
      </Band>
      <Band labelledBy="work-archive">
        <div data-projects-section="archive">
          <h2 id="work-archive" class="mb-2 text-2xl font-semibold">
            {WORK_WORDS.archive},{` `}
            <span>{formatYearSpan(yearSpan(archive.map((e) => e.project)))}</span>
          </h2>
          <p data-archive-frame class="mb-4 text-muted">{archiveFrame(archive)}</p>
          <ul class="border-y border-subtle">
            {archive.map((entry) => (
              <ArchiveRow
                key={entry.project.slug}
                entry={entry}
                hiredAgain={hiredAgain.has(entry.project.slug)}
              />
            ))}
          </ul>
        </div>
      </Band>
      <ClosingBand
        scheduleUrl={state.scheduleUrl}
        links={[
          { href: `/catalog`, label: WORK_WORDS.services },
          { href: `/how-i-work`, label: WORK_WORDS.howIWork },
          { href: `/infrastructure`, label: WORK_WORDS.infrastructure },
        ]}
      />
      <Band>
        <p data-tools-line class="text-sm text-muted">
          <a href="/tools" class={`inline-flex min-h-11 items-center ${TEXT_LINK}`}>
            {WORK_WORDS.tools}
            {ARROW}
          </a>
        </p>
      </Band>
    </SiteFrame>
  )
})
