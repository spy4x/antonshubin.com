import { CaseFrame } from "../../components/case-frame/case-frame.tsx"
import { WhatIBuilt } from "../../components/case-frame/case-parts.tsx"
import { projectScreenshots, requireProject } from "../../content/projects.ts"
import CaseScreenTour from "../../islands/case-screen-tour.tsx"
import { define } from "../../utils.ts"

/** The tour's heading, also the tab list's name: the description calls it a four-step app. */
const TOUR_HEADING = `The four steps`

/**
 * Each step's line, in the order of the screenshots, in the description's own words: the five
 * languages, the privacy consent, the dose, day and time selection, and the in-browser calendar
 * file.
 */
const STEP_TEXT = [
  `Five languages: English, French, German, Portuguese and Japanese.`,
  `Privacy consent.`,
  `Dose, day and time selection.`,
  `In-browser ICS generation for mobile and desktop calendars.`,
]

/**
 * `/work/sogroya`: the case frame with the app's four real steps as the hero, a phone
 * `ScreenTour`; no working reminder demo. The middle is "What I built".
 */
export default define.page(function SogroyaPage({ state }) {
  const project = requireProject(`sogroya`)
  const steps = projectScreenshots(project).map((shot, i) => ({
    id: `sogroya-${shot.alt.toLowerCase()}`,
    label: shot.alt,
    text: STEP_TEXT[i],
    image: { src: shot.src, alt: shot.alt, width: shot.width ?? 780, height: shot.height ?? 1688 },
  }))
  return (
    <CaseFrame
      state={state}
      project={project}
      hero={
        <section aria-labelledby="case-tour">
          <h2 id="case-tour" class="mb-6 text-2xl font-semibold">{TOUR_HEADING}</h2>
          <CaseScreenTour
            item="sogroya"
            steps={steps}
            frame="phone"
            label={TOUR_HEADING}
            hero
          />
        </section>
      }
    >
      <WhatIBuilt project={project} />
    </CaseFrame>
  )
})
