import type { ComponentChildren, JSX } from "preact"
import { breadcrumbListJsonLd } from "@spy4x/platform/universal/seo"
import { AUTHOR_URL } from "../../brand.ts"
import {
  CASE_WORDS,
  caseDescription,
  caseTitle,
  relatedProjects,
  reviewsFirst,
} from "../../content/case-page.ts"
import { SITE_JSON_LD } from "../../content/home-json-ld.ts"
import { type Period, type Project, projectScreenshots } from "../../content/projects.ts"
import { projectTestimonials } from "../../content/testimonials.ts"
import { projectLead, WORK_PATH, WORK_WORDS, workHref } from "../../content/work.ts"
import { SITE_NAME, SiteFrame } from "../../site.tsx"
import type { State } from "../../utils.ts"
import { Band } from "../band.tsx"
import { ProjectReviews } from "../project-reviews.tsx"
import { CaseBand, CaseBuilt, CaseGallery, CaseMore, WhatIBuilt } from "./case-parts.tsx"
import { CaseHero } from "./case-hero.tsx"

/** The mark before the back link's word. */
const BACK_MARK = `‹`

/** A period as schema.org `temporalCoverage`: "2021", "2018/2019" or "2024/.." while ongoing. */
function temporalCoverage(period: Period): string {
  if (period.ongoing) return `${period.from}/..`
  if (period.to && period.to !== period.from) return `${period.from}/${period.to}`
  return `${period.from}`
}

/**
 * The project's JSON-LD node, from fields the `Project` record already holds: no invented dates,
 * ratings or facts. A `CreativeWork` whose `@id` is the `#project` node `/work`'s `ItemList` points
 * at, whose `author` and `creator` are the site-wide Person and whose `isPartOf` is the WebSite.
 * `image` lists the screenshots, then the logo; `abstract` is the lead; `alternativeHeadline` is
 * the `kind` line.
 *
 * No `Review` or `AggregateRating`: the reviews are the client's words on Upwork, and self-served
 * review markup is not eligible for rich results. No `sourceOrganization`: `madeForName` is mostly
 * a person, not an organization.
 */
export function projectJsonLd(project: Project, origin: string): Record<string, unknown> {
  const canonical = `${origin}${workHref(project.slug)}`
  const images = [
    ...projectScreenshots(project).map((s) => `${origin}${s.src}`),
    ...(project.logoImageURL ? [`${origin}${project.logoImageURL}`] : []),
  ]
  const person = { "@id": `${AUTHOR_URL}/#person` }
  return {
    "@context": `https://schema.org`,
    "@type": `CreativeWork`,
    "@id": `${AUTHOR_URL}${workHref(project.slug)}#project`,
    "name": project.title,
    ...(project.alternateName ? { "alternateName": project.alternateName } : {}),
    ...(project.kind ? { "alternativeHeadline": project.kind } : {}),
    "description": project.description,
    "abstract": projectLead(project),
    "url": canonical,
    ...(images.length > 0 ? { "image": images } : {}),
    "author": person,
    "creator": person,
    "isPartOf": { "@id": `${AUTHOR_URL}/#website` },
    ...(project.tags && project.tags.length > 0 ? { "keywords": project.tags.join(`, `) } : {}),
    ...(project.externalURL && !project.externalURLDead ? { "sameAs": [project.externalURL] } : {}),
    ...(project.archived ? { "creativeWorkStatus": `Archived` } : {}),
    ...(project.period
      ? {
        "dateCreated": String(project.period.from),
        "temporalCoverage": temporalCoverage(project.period),
      }
      : {}),
    "mainEntityOfPage": { "@type": `WebPage`, "@id": canonical },
  }
}

/**
 * The shared frame of a `/work/<slug>` page: the head and JSON-LD, the back link, the hero, the
 * middle, the client's reviews, "How it is built" beside the fact card, "More client work" and the
 * closing band. A page with its own middle passes it as `children`, and `ownReviews` when that
 * middle shows the reviews itself; the generic page passes neither.
 */
export function CaseFrame(
  { state, project, hero, children, ownReviews = false }: {
    state: State
    project: Project
    /** Replaces the hero picture with the page's own first media, shown full width under the title. */
    hero?: ComponentChildren
    children?: ComponentChildren
    ownReviews?: boolean
  },
): JSX.Element {
  const origin = state.webAppOrigin
  const reviews = projectTestimonials(project.slug)
  const reviewsEl = <ProjectReviews project={project} reviews={reviews} />
  const inMiddle = children === undefined && reviewsFirst(project)
  const middle = children ?? (
    <>
      <CaseGallery project={project} />
      {inMiddle && reviewsEl}
      <WhatIBuilt project={project} />
    </>
  )
  const path = workHref(project.slug)
  const head = {
    title: caseTitle(project),
    fullTitle: true,
    description: caseDescription(project),
    oneLanguage: true,
    ogType: `article` as const,
    image: {
      url: `${origin}/img/og/projects/${project.slug}.png`,
      alt: project.title,
      width: 1200,
      height: 630,
    },
    jsonLd: [
      ...SITE_JSON_LD,
      projectJsonLd(project, origin),
      breadcrumbListJsonLd(`${origin}${path}`, [
        { name: SITE_NAME, href: `${origin}/` },
        { name: WORK_WORDS.crumb, href: `${origin}${WORK_PATH}` },
        { name: project.title },
      ]),
    ],
  }
  return (
    <SiteFrame state={state} path={path} head={head}>
      <Band label={project.title}>
        <nav aria-label={WORK_WORDS.crumb} class="mb-6 text-sm">
          <a href={WORK_PATH} class="text-muted underline underline-offset-4 hover:text-foreground">
            {BACK_MARK} {CASE_WORDS.back}
          </a>
        </nav>
        <CaseHero project={project} media={hero} />
        <div data-case-middle class="mt-16 space-y-16">
          {middle}
          {!inMiddle && !ownReviews && reviewsEl}
          <CaseBuilt project={project} scheduleUrl={state.scheduleUrl} />
          <CaseMore related={relatedProjects(project)} />
        </div>
      </Band>
      <CaseBand project={project} review={reviews[0]} scheduleUrl={state.scheduleUrl} />
    </SiteFrame>
  )
}
