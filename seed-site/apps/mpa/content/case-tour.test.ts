import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { tourStepId, tourSteps } from "./case-tour.ts"
import { requireProject } from "./projects.ts"

describe(`tourSteps`, () => {
  it(`throws on a caption the project has no screenshot for`, () => {
    expect(() => tourSteps(requireProject(`smartlite`), [{ caption: `Nope` }])).toThrow(
      `smartlite has no screenshot "Nope"`,
    )
  })

  it(`keeps the order of the picks and gives each step its id, label, line, group and image`, () => {
    const steps = tourSteps(requireProject(`smartlite`), [
      { caption: `Users`, group: `Admin`, text: `Roles.` },
      { caption: `Alerts`, label: `Failures` },
    ])

    expect(steps).toEqual([
      {
        id: `smartlite-users`,
        label: `Users`,
        text: `Roles.`,
        group: `Admin`,
        image: {
          src: `/img/projects/smartlite/06-users.webp`,
          alt: `Users`,
          width: 1440,
          height: 1000,
        },
      },
      {
        id: `smartlite-alerts`,
        label: `Failures`,
        text: undefined,
        group: undefined,
        image: {
          src: `/img/projects/smartlite/03-alerts.webp`,
          alt: `Alerts`,
          width: 1440,
          height: 1000,
        },
      },
    ])
  })

  it(`gives only the step showing the project's first screenshot its heroSrcset, with sizes`, () => {
    const smartlite = requireProject(`smartlite`)
    const steps = tourSteps(smartlite, [
      { caption: `Alerts` },
      { caption: `Dashboard with invented poles` },
    ])

    expect(steps.map((s) => s.image.srcset)).toEqual([undefined, smartlite.heroSrcset])
    expect(steps[1].image.sizes).toBeTruthy()
    expect(`sizes` in steps[0].image).toBe(false)
  })

  it(`drops " (mobile)" from the image's alt in the phone frame only`, () => {
    const picks = [{ caption: `Scripts (mobile)` }]

    expect(tourSteps(requireProject(`roley`), picks, `phone`)[0].image.alt).toBe(`Scripts`)
    expect(tourSteps(requireProject(`roley`), picks)[0].image.alt).toBe(`Scripts (mobile)`)
  })
})

describe(`tourStepId`, () => {
  it(`writes the caption in kebab case after the slug, without a trailing dash`, () => {
    expect(tourStepId(`roley`, `Scripts (mobile)`)).toBe(`roley-scripts-mobile`)
  })
})
