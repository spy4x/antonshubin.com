import type { JSX } from "preact"
import { WORDS } from "../content/home.ts"
import type { Project } from "../content/projects.ts"
import { NewTabHint } from "./new-tab-hint.tsx"

const LINK = `text-muted underline underline-offset-4 hover:text-foreground`

/**
 * Who wrote a review and where: "<client> reviewed on Upwork", with the client's name linked to
 * their profile and "Upwork" linked to the review's `href`. A project with no named client reads
 * "Reviewed on Upwork".
 */
export function ReviewSource(
  { project, href }: { project: Project; href?: string },
): JSX.Element {
  const upwork = href
    ? (
      <a href={href} target="_blank" rel="noopener noreferrer" class={LINK}>
        {WORDS.upwork}
        <NewTabHint />
      </a>
    )
    : WORDS.upwork
  if (!project.madeForName) {
    return <span data-review-source>{WORDS.reviewedOnCap} {upwork}</span>
  }
  const name = project.madeForURL
    ? (
      <a
        href={project.madeForURL}
        target="_blank"
        rel="noopener noreferrer"
        class={`${LINK} whitespace-nowrap`}
      >
        {project.madeForName}
        <NewTabHint />
      </a>
    )
    : project.madeForName
  return <span data-review-source>{name} {WORDS.reviewedOn} {upwork}</span>
}
