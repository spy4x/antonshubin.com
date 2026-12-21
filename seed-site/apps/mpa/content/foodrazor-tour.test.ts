import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { foodRazorSteps, stepsOn, youTubeId } from "./foodrazor-tour.ts"
import { requireProject } from "./projects.ts"

const project = requireProject(`foodrazor`)

describe(`the FoodRazor tour's data`, () => {
  it(`names every step with a phrase of the project description`, () => {
    const description = project.description.toLowerCase()

    const missing = foodRazorSteps.map((s) => s.label)
      .filter((label) => !description.includes(label.toLowerCase()))

    expect(missing).toEqual([])
  })

  it(`uses each step file once, and every file is one of the project's screenshots`, () => {
    const files = foodRazorSteps.flatMap((s) => Object.values(s.files))

    for (const file of files) expect(project.screenshotURLs).toContain(file)
    expect(new Set(files).size).toBe(files.length)
  })

  it(`has every step on the phone and leaves orders out of the desktop tour`, () => {
    expect(stepsOn(`phone`).map((s) => s.id)).toEqual([`invoices`, `orders`, `prices`])
    expect(stepsOn(`desktop`).map((s) => s.id)).toEqual([`invoices`, `prices`])
  })
})

describe(`youTubeId`, () => {
  it(`reads the id from the project's embed URL`, () => {
    expect(youTubeId(project.videoURL!)).toBe(`IL3M0A7g0SE`)
  })

  it(`throws on an embed URL that ends in a slash`, () => {
    expect(() => youTubeId(`https://youtube.com/embed/`)).toThrow(`no YouTube id`)
  })
})
