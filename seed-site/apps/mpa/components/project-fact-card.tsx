import type { JSX } from "preact"
import { Button } from "@spy4x/preact-ui/button"
import { eventAttrs } from "../content/analytics.ts"
import { CASE_WORDS } from "../content/case-page.ts"
import { similarWorkLink } from "../content/catalog.ts"
import { BOOK_HREF, BOOK_LABEL } from "../content/home.ts"
import { formatPeriod, type Project } from "../content/projects.ts"
import { projectStatus } from "../content/work.ts"
import { Fact, FactCard, FactStatus } from "./fact-card.tsx"
import { ARROW, TEXT_LINK } from "./home-section.tsx"
import { NewTabHint } from "./new-tab-hint.tsx"

/**
 * The case page's fact card: who it was for, the role, when, the status as shape plus word and
 * the live link, then the Book action and the matching service. It sits beside "How it is built",
 * after the story.
 * Book shows only with a schedule URL, as in the closing band.
 */
export function ProjectFactCard(
  { project, scheduleUrl }: { project: Project; scheduleUrl?: string },
): JSX.Element {
  const status = projectStatus(project)
  const live = project.externalURL && !project.externalURLDead ? project.externalURL : undefined
  const similar = project.catalogSlug ? similarWorkLink(project.catalogSlug, `card`) : undefined
  return (
    <FactCard label={CASE_WORDS.facts} data-project-facts>
      <dl class="space-y-2 text-sm">
        {project.madeForName && (
          <Fact term={CASE_WORDS.client}>
            {project.madeForURL
              ? (
                <a
                  href={project.madeForURL}
                  target="_blank"
                  rel="noopener noreferrer"
                  class={TEXT_LINK}
                >
                  {project.madeForName}
                  <NewTabHint />
                </a>
              )
              : project.madeForName}
          </Fact>
        )}
        {project.role && <Fact term={CASE_WORDS.role}>{project.role}</Fact>}
        {project.period && <Fact term={CASE_WORDS.when}>{formatPeriod(project.period)}</Fact>}
        {status && (
          <Fact term={CASE_WORDS.status}>
            <FactStatus status={status} />
          </Fact>
        )}
        {live && (
          <Fact term={project.externalURLLabel ? CASE_WORDS.link : CASE_WORDS.liveSite}>
            <a
              href={live}
              target="_blank"
              rel="noopener noreferrer"
              {...eventAttrs(`outbound`, { to: `live`, item: project.slug })}
              class={`${TEXT_LINK} break-words`}
            >
              {project.externalURLLabel ?? live.replace(/^https?:\/\//, ``)}
              <NewTabHint />
            </a>
          </Fact>
        )}
      </dl>
      {scheduleUrl && (
        <div class="mt-6">
          <Button
            href={BOOK_HREF}
            variant="outline"
            class="w-full justify-center"
            {...eventAttrs(`book`, { place: `card`, item: project.slug })}
          >
            {BOOK_LABEL}
          </Button>
        </div>
      )}
      {similar && (
        <a href={similar.href} {...similar.attrs} class={`mt-3 inline-block text-sm ${TEXT_LINK}`}>
          {similar.label}
          {ARROW}
        </a>
      )}
    </FactCard>
  )
}
