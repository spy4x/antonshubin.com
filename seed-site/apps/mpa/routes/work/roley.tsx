import { CaseFrame } from "../../components/case-frame/case-frame.tsx"
import { WhatIBuilt } from "../../components/case-frame/case-parts.tsx"
import { type TourPick, tourSteps } from "../../content/case-tour.ts"
import { requireProject } from "../../content/projects.ts"
import CaseScreenTour from "../../islands/case-screen-tour.tsx"
import { define } from "../../utils.ts"

/** The tour's heading, also the tab list's name. */
const TOUR_HEADING = `Make a movie in four steps`

/**
 * The four steps, named after the description's "Pick a script, record scene-by-scene, and the
 * app stitches the clips into a finished movie", each on its real screen. The home, script, my
 * movies, editor and sign-in screens stay out: they are not steps of making the movie.
 */
const TOUR_PICKS: TourPick[] = [
  {
    caption: `Scripts (mobile)`,
    label: `Pick a script`,
    text: `Physical craft boxes of scripts, props and costumes pair with the app.`,
  },
  {
    caption: `Recorder (mobile)`,
    label: `Record scene by scene`,
    text: `The digital recorder films one scene at a time.`,
  },
  {
    caption: `Processing (mobile)`,
    label: `Let the app stitch it`,
    text:
      `An ffmpeg.wasm video pipeline stitches the clips into a finished movie, with intro and ending credits and 50+ transitions.`,
  },
  {
    caption: `Watch (mobile)`,
    label: `Watch the movie`,
    text: `The finished movie.`,
  },
]

/** The description's sentence that says the screens are not the client's. */
const DISCLOSURE = /The screenshots on this page are a portfolio re-imagination[^.]*\./

/**
 * `/work/roley`: the case frame with "Make a movie in four steps", a phone tour of the real flow,
 * as the hero, the disclosure that these are a re-imagination right above the frame, then "What I
 * built". The lead keeps the honest ending: the client changed course just before launch.
 */
export default define.page(function RoleyPage({ state }) {
  const project = requireProject(`roley`)
  const match = project.description.match(DISCLOSURE)
  // The screens are never shown without the sentence that says they are not the client's.
  if (!match) throw new Error(`Roley's description lost its disclosure`)
  const [disclosure] = match
  const rest = project.description.replace(disclosure, ``).trim()
  return (
    <CaseFrame
      state={state}
      project={project}
      hero={
        <section aria-labelledby="case-tour">
          <h2 id="case-tour" class="text-2xl font-semibold">{TOUR_HEADING}</h2>
          <p data-case-disclosure class="mb-6 mt-2 max-w-2xl text-sm text-muted">
            {disclosure}
          </p>
          <CaseScreenTour
            item="roley"
            steps={tourSteps(project, TOUR_PICKS, `phone`)}
            frame="phone"
            label={TOUR_HEADING}
            hero
          />
        </section>
      }
    >
      <WhatIBuilt project={{ ...project, description: rest }} />
    </CaseFrame>
  )
})
