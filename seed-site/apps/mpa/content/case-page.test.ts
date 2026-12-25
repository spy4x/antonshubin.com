import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import {
  CASE_DESCRIPTION_MAX,
  caseDescription,
  caseTitle,
  caseTopLine,
  CUSTOM_CASE_SLUGS,
  genericCaseProject,
  heroShot,
  projectHeadline,
  relatedProjects,
  reviewsFirst,
  sameFounder,
  stripSlideWidth,
  stripTile,
  TITLE_MAX,
} from "./case-page.ts"
import { type Project, PROJECTS } from "./projects.ts"

const base: Project = {
  title: `Lamp`,
  slug: `lamp`,
  description: `A lamp app. It turns lamps on. It also turns them off.`,
}

const find = (slug: string) => PROJECTS.find((p) => p.slug === slug)!

describe(`a case page's words`, () => {
  it(`joins the name and the kind line in the headline`, () => {
    expect(projectHeadline({ ...base, kind: `app for lamps` })).toBe(`Lamp: app for lamps`)
    expect(projectHeadline(base)).toBe(`Lamp`)
  })

  it(`names the site after the headline when both fit, and keeps the kind line alone when not`, () => {
    expect(caseTitle({ ...base, kind: `app for lamps` })).toBe(`Lamp: app for lamps · Anton Shubin`)
    const kind = `x`.repeat(TITLE_MAX - `Lamp:  · Anton Shubin`.length)
    expect(caseTitle({ ...base, kind })).toBe(`Lamp: ${kind} · Anton Shubin`)
    expect(caseTitle({ ...base, kind: `${kind}x` })).toBe(`Lamp: ${kind}x`)
  })

  it(`leads the description with the outcome and leaves out a sentence about screenshots or one that does not fit, never cutting one`, () => {
    const p: Project = {
      ...base,
      kind: `app for lamps`,
      outcome: `Lit 40 rooms`,
      madeForName: `Ann`,
      period: { from: 2020 },
      description: `A lamp app. The screenshots show it. ${`Long `.repeat(40)}words. Short end.`,
    }
    expect(caseDescription(p)).toBe(`Lit 40 rooms. A lamp app. Built for Ann, 2020. Short end.`)
  })

  it(`says the kind when the first sentence does not fit beside the outcome`, () => {
    const p: Project = {
      ...base,
      kind: `app for lamps`,
      outcome: `o`.repeat(100),
      description: `${`First `.repeat(12)}sentence. Second.`,
    }
    expect(caseDescription(p).startsWith(`${`o`.repeat(100)}. App for lamps.`)).toBe(true)
  })

  it(`leaves out a kind line that repeats the outcome's figure`, () => {
    const p: Project = {
      ...base,
      kind: `control for about 200 lamp poles`,
      outcome: `About 200 lamp poles live`,
      description: `${`First `.repeat(30)}sentence.`,
    }
    expect(caseDescription(p)).toBe(`About 200 lamp poles live.`)
  })

  it(`gives no client project a description over the limit or cut`, () => {
    for (const p of PROJECTS) {
      const d = caseDescription(p)
      expect(d.length > 40 && d.length <= CASE_DESCRIPTION_MAX, `${p.slug}: ${d}`).toBe(true)
      expect(/[.!?]$/.test(d) && !d.includes(`…`), `${p.slug}: ${d}`).toBe(true)
      if (p.outcome) expect(d.startsWith(p.outcome), `${p.slug}: ${d}`).toBe(true)
    }
  })

  it(`names the client and the years in the top line, or says client work`, () => {
    expect(
      caseTopLine({ ...base, madeForName: `Ann`, period: { from: 2024, ongoing: true } }),
    ).toBe(`For Ann · 2024–now`)
    expect(caseTopLine({ ...base, period: { from: 2017 } })).toBe(`Client work · 2017`)
  })
})

describe(`a case page's hero`, () => {
  it(`is the first screenshot, sized, in a phone frame only when it is a bare phone screen`, () => {
    expect(
      heroShot({
        ...base,
        screenshotURLs: [`01-home.webp`],
        heroSize: { width: 1600, height: 1000 },
      }),
    ).toEqual({
      src: `/img/projects/lamp/01-home.webp`,
      alt: `Home`,
      width: 1600,
      height: 1000,
      phone: false,
      srcset: undefined,
      portrait: false,
    })
    const phone = heroShot({
      ...base,
      screenshotURLs: [`01-home-mobile.webp`],
      screenshotSize: { width: 780, height: 1688 },
    })
    expect([phone?.phone, phone?.portrait]).toEqual([true, true])
    const store = heroShot({
      ...base,
      screenshotURLs: [`1.webp`],
      screenshotSize: { width: 460, height: 996 },
    })
    expect([store?.phone, store?.portrait]).toEqual([false, true])
    expect(heroShot(base)).toBeUndefined()
  })

  it(`passes the project's heroSrcset through, and has none without one`, () => {
    const lamp = {
      ...base,
      screenshotURLs: [`01-home.webp`],
      heroSize: { width: 1600, height: 1000 },
    }
    expect(heroShot(lamp)?.srcset).toBeUndefined()
    const srcset = `/a-800.webp 800w, /a.webp 1600w`
    expect(heroShot({ ...lamp, heroSrcset: srcset })?.srcset).toBe(srcset)
  })

  it(`lets a strip picture be as wide as a landscape hero and as tall as the page's own`, () => {
    const shot = { src: `/a.webp`, alt: `A`, phone: false }
    expect(stripTile({ ...shot, width: 1600, height: 1000, portrait: false })).toEqual({
      width: 33,
      height: 20.55,
    })
    expect(stripTile({ ...shot, width: 1600, height: 2021, portrait: true })).toEqual({
      width: 33,
      height: 20.05,
    })
    expect(stripTile({ ...shot, portrait: false })).toBeUndefined()
    expect(stripTile(undefined)).toBeUndefined()
  })

  it(`draws a strip picture as large as fits the tile in its own shape`, () => {
    const tile = { width: 33, height: 20.55 }
    expect(stripSlideWidth({ width: 1600, height: 767 }, tile)).toBe(33)
    expect(stripSlideWidth({ width: 1600, height: 1277 }, tile)).toBe(25.87)
    expect(stripSlideWidth({ width: 730, height: 1292 }, tile)).toBe(11.74)
    expect(stripSlideWidth({}, tile)).toBe(33)
  })
})

describe(`a case page's middle`, () => {
  it(`puts the reviews first only for projects from 2018 or before`, () => {
    expect(reviewsFirst({ ...base, period: { from: 2018 } })).toBe(true)
    expect(reviewsFirst({ ...base, period: { from: 2019 } })).toBe(false)
    for (const p of PROJECTS) expect(reviewsFirst(p), p.slug).toBe((p.period?.from ?? 0) <= 2018)
  })

  it(`links each of a founder's two projects to the other, with one sentence`, () => {
    const line =
      `Nastassia Ponomarenko first hired me for Connectful, then again for Corecircle, her next product.`
    expect(sameFounder(find(`corecircle`))?.other.slug).toBe(`connectful`)
    expect(sameFounder(find(`connectful`))?.other.slug).toBe(`corecircle`)
    expect(sameFounder(find(`corecircle`))?.line).toBe(line)
    expect(sameFounder(find(`connectful`))?.line).toBe(line)
    expect(sameFounder(base)).toBeUndefined()
  })

  it(`ranks related projects by shared tags, never lists the project itself, and stops at three`, () => {
    const related = relatedProjects(find(`sajari`))
    expect(related).toHaveLength(3)
    expect(related.map((p) => p.slug)).not.toContain(`sajari`)
    // Both share AngularJS with Sajari; the archive's newest-first order breaks the tie.
    expect(related.slice(0, 2).map((p) => p.slug)).toEqual([`microwork`, `calltrack`])
  })
})

describe(`the generic case page's projects`, () => {
  it(`answers for a project with no page of its own`, () => {
    for (const slug of [`gopingu`, `microwork`, `calltrack`, `sajari`, `code-review`]) {
      expect(genericCaseProject(slug)?.slug).toBe(slug)
    }
  })

  it(`leaves a custom page's slug and an unknown or missing one to a 404`, () => {
    for (const slug of CUSTOM_CASE_SLUGS) expect(genericCaseProject(slug), slug).toBeUndefined()
    expect(genericCaseProject(`nope`)).toBeUndefined()
    expect(genericCaseProject(undefined)).toBeUndefined()
  })
})
