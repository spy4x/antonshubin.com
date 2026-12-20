import type { ComponentChildren, JSX } from "preact"
import { Button } from "@spy4x/preact-ui/button"
import { StatusMark } from "@spy4x/preact-ui/status-mark"
import { WindowFrame } from "@spy4x/preact-ui/window-frame"
import { eventAttrs } from "../../content/analytics.ts"
import { caseTopLine, type HeroShot, heroShot, upperFirst } from "../../content/case-page.ts"
import type { Project } from "../../content/projects.ts"
import { projectLead, projectStatus } from "../../content/work.ts"
import { NewTabHint } from "../new-tab-hint.tsx"

/** Between the parts of the top line. */
const SEPARATOR = `·`

/** The project's small logo beside the `<h1>`; decorative, since the heading names it. */
function LogoMark({ project }: { project: Project }): JSX.Element | null {
  if (!project.logoImageURL) return null
  return (
    <img
      src={project.logoImageURL}
      alt=""
      aria-hidden="true"
      width={48}
      height={48}
      class={`size-12 shrink-0 object-contain${
        project.logoPlate ? ` rounded-lg bg-white p-2` : ``
      }${project.logoOnDark ? ` rounded-lg bg-foreground p-2 dark:bg-transparent` : ``}`}
    />
  )
}

/**
 * The first screenshot in the plain frame, or the phone frame for a bare phone screen, kept narrow
 * when it is taller than wide: the page's one eager, high-priority image, with its caption (the
 * `alt`) under it. `sizes` goes with `srcset` only.
 */
function CaseHeroMedia({ shot }: { shot: HeroShot }): JSX.Element {
  return (
    <WindowFrame
      variant={shot.phone ? `phone` : `plain`}
      caption={shot.alt}
      class={shot.portrait ? `mx-auto w-full max-w-60 lg:max-w-64` : undefined}
    >
      <img
        src={shot.src}
        srcset={shot.srcset}
        sizes={shot.srcset
          ? shot.portrait
            ? `(min-width: 1024px) 256px, 240px`
            : `(min-width: 1024px) 528px, calc(100vw - 2rem)`
          : undefined}
        alt={shot.alt}
        width={shot.width}
        height={shot.height}
        loading="eager"
        fetchpriority="high"
        data-case-hero
        class={shot.phone ? `h-full w-full object-cover object-top` : `block h-auto w-full`}
      />
    </WindowFrame>
  )
}

/** The one secondary action under the lead: the live product, or the document the project made. */
function SecondaryLink({ project }: { project: Project }): JSX.Element | null {
  const href = project.externalURL
  if (!href || project.externalURLDead) return null
  return (
    <Button
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      variant="outline"
      data-case-secondary
      {...eventAttrs(`outbound`, { to: `live`, item: project.slug, place: `hero` })}
      class="mt-6 w-full justify-center sm:w-auto"
    >
      {project.externalURLLabel ?? href.replace(/^https?:\/\//, ``)}
      <NewTabHint />
    </Button>
  )
}

/**
 * The top line (client and years, role, status), the `<h1>` with the product's name and what it is
 * (`kind`) on a second line, the outcome as the lead, one secondary link, then the hero picture.
 * From 1024px the picture sits in the right column beside the title block; at 390px it follows
 * the lead. `media` replaces the picture: the page's own walkthrough, shown full width below.
 */
export function CaseHero(
  { project, media }: { project: Project; media?: ComponentChildren },
): JSX.Element {
  const status = projectStatus(project)
  const shot = media === undefined ? heroShot(project) : undefined
  const topParts = [
    caseTopLine(project),
    project.role,
    status && (
      <span data-case-status class="whitespace-nowrap text-foreground">
        <StatusMark status={status} />
      </span>
    ),
  ].filter(Boolean)
  return (
    <header
      data-case-hero-block
      class={shot
        ? `grid gap-8 lg:items-start ${
          shot.portrait
            ? `lg:grid-cols-[minmax(0,1fr)_minmax(0,18rem)]`
            : `lg:grid-cols-[minmax(0,1fr)_minmax(0,33rem)]`
        }`
        : ``}
    >
      <div class="min-w-0 lg:col-start-1 lg:row-start-1">
        {
          /* Every part after the first starts with its separator, and the row sits one separator's
            width left of a box that clips it, so a part that wraps to a new line drops its
            separator: no line starts or ends with one. Below 640px the client and years fill the
            first line, so the role and status always start the second. */
        }
        <div class="overflow-hidden">
          <p
            data-case-top
            class="-ms-6 flex flex-wrap items-center gap-y-1 text-sm text-muted"
          >
            {topParts.map((part, i) => (
              <span
                key={i}
                class={`flex items-center${i === 0 ? ` basis-full sm:basis-auto` : ``}`}
              >
                <span aria-hidden="true" class="w-6 shrink-0 text-center">{SEPARATOR}</span>
                {part}
              </span>
            ))}
          </p>
        </div>
        <div class="mt-4 flex items-start gap-4">
          <LogoMark project={project} />
          <h1 class="text-3xl font-semibold text-balance sm:text-4xl">
            {project.title}
            {project.kind && (
              <>
                <span class="sr-only">:</span>{" "}
                <span data-case-kind class="mt-2 block text-xl font-normal text-muted sm:text-2xl">
                  {upperFirst(project.kind)}
                </span>
              </>
            )}
          </h1>
        </div>
        <p data-project-lead class="mt-6 text-xl leading-snug text-balance">
          {projectLead(project)}
        </p>
        <SecondaryLink project={project} />
      </div>
      {shot && (
        <div class="min-w-0 lg:col-start-2 lg:row-start-1">
          <CaseHeroMedia shot={shot} />
        </div>
      )}
      {media !== undefined && media !== null && <div data-case-hero-media class="mt-8">{media}
      </div>}
    </header>
  )
}
