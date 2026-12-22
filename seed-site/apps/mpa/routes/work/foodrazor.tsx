import { HttpError } from "@spy4x/preact-server"
import { CaseFrame } from "../../components/case-frame/case-frame.tsx"
import { WhatIBuilt } from "../../components/case-frame/case-parts.tsx"
import {
  FOODRAZOR_POSTER,
  type FoodRazorDevice,
  foodRazorDevices,
  foodRazorSteps,
  stepsOn,
  youTubeId,
} from "../../content/foodrazor-tour.ts"
import { projectScreenshots, requireProject, screenshotCaption } from "../../content/projects.ts"
import CaseDeviceTour from "../../islands/case-device-tour.tsx"
import CaseYouTube from "../../islands/case-youtube.tsx"
import { define } from "../../utils.ts"

const ITEM = `foodrazor`
const HEADING = `From a paper invoice to a price change`
const VIDEO_LABEL = `Video`
const VIDEO_TITLE = `video overview`

/** The line under a device's tour naming the steps it has no screenshot for. */
function missingOn(device: FoodRazorDevice): string | undefined {
  const missing = foodRazorSteps.filter((s) => !s.files[device])
  if (missing.length === 0) return undefined
  return `${missing.map((s) => s.label).join(`, `)}: no ${device} screenshot.`
}

/**
 * `/work/foodrazor`: the case frame with the project's real YouTube video as the hero, behind a
 * self-hosted poster, then "From a paper invoice to a price change", the description's three verbs
 * as a walkthrough of the real screenshots with a Phone and Desktop switch, and "What I built".
 */
export default define.page(function FoodRazorPage({ state }) {
  const project = requireProject(ITEM)
  if (!project.videoURL) throw new HttpError(404)
  const shots = projectScreenshots(project)
  const shot = (file: string) => shots.find((s) => s.src.endsWith(`/${file}`))!
  // The caption numbers the screenshot within this device's tour, not among all twelve:
  // "Screenshot 2 of 3".
  const tour = (device: FoodRazorDevice) =>
    stepsOn(device).map((step, i, steps) => {
      const file = step.files[device]!
      const s = shot(file)
      const [width, height] = device === `phone` ? [624, 1250] : [1600, 801]
      return {
        id: `foodrazor-${device}-${step.id}`,
        label: step.label,
        image: { src: s.src, alt: screenshotCaption(file, i, steps.length), width, height },
      }
    })
  return (
    <CaseFrame
      state={state}
      project={project}
      hero={
        <section id="case-video" aria-label={VIDEO_LABEL} class="max-w-6xl">
          <CaseYouTube
            videoId={youTubeId(project.videoURL)}
            title={`${project.title} ${VIDEO_TITLE}`}
            poster={{
              src: FOODRAZOR_POSTER,
              srcset:
                `/img/projects/foodrazor/video-poster-640.webp 640w, /img/projects/foodrazor/video-poster.webp 1280w`,
              sizes: `(min-width: 1024px) 56rem, calc(100vw - 2rem)`,
              width: 1280,
              height: 720,
            }}
          />
        </section>
      }
    >
      <section aria-labelledby="fr-tour-heading">
        <h2 id="fr-tour-heading" class="mb-6 text-2xl font-semibold">{HEADING}</h2>
        <CaseDeviceTour
          item={ITEM}
          label={HEADING}
          legend="Show the screens on"
          devices={foodRazorDevices.map((d) => ({
            id: d.id,
            label: d.label,
            frame: d.id === `phone` ? `phone` : `plain`,
            steps: tour(d.id),
            note: missingOn(d.id),
          }))}
        />
      </section>
      <WhatIBuilt project={project} />
    </CaseFrame>
  )
})
