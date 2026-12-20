import type { ScreenTourStep } from "@spy4x/preact-ui/screen-tour"
import { type Project, projectScreenshots } from "./projects.ts"

/** A step as the server hands it over: plain data, so it crosses the island boundary. */
export interface CaseTourStep extends Omit<ScreenTourStep, `text`> {
  text?: string
}

/** One pick: the screenshot's caption, its line, and the group it sits under. */
export interface TourPick {
  /** The caption `projectScreenshots()` gives the screenshot ("Lamp profiles"). */
  caption: string
  /** The tab's name, when it is not the caption ("Pick a script"). */
  label?: string
  text?: string
  group?: string
}

/** The step id: the slug and the caption in kebab case ("smartlite-lamp-profiles"). */
export function tourStepId(slug: string, caption: string): string {
  return `${slug}-${caption.toLowerCase().replace(/[^a-z0-9]+/g, `-`)}`.replace(/-+$/, ``)
}

/**
 * The tour's steps, in the order of `picks`, with the captions `projectScreenshots()` makes from
 * the file names. Throws on a caption the project has no screenshot for, so a renamed file fails
 * the build, not the page. In the `phone` frame a caption drops its " (mobile)": the frame says it.
 */
export function tourSteps(
  project: Project,
  picks: TourPick[],
  frame: `plain` | `phone` = `plain`,
): CaseTourStep[] {
  const shots = projectScreenshots(project)
  return picks.map((pick) => {
    const shot = shots.find((s) => s.alt === pick.caption)
    if (!shot) throw new Error(`${project.slug} has no screenshot "${pick.caption}"`)
    return {
      id: tourStepId(project.slug, pick.caption),
      label: pick.label ?? pick.caption,
      text: pick.text,
      group: pick.group,
      image: {
        src: shot.src,
        alt: frame === `phone` ? shot.alt.replace(/ \(mobile\)$/, ``) : shot.alt,
        width: shot.width ?? 1440,
        height: shot.height ?? 1000,
      },
    }
  })
}
