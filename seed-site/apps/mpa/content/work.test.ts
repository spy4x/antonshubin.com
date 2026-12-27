import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { ROLE } from "./home.ts"
import {
  archiveProjects,
  HIGHLIGHT_SLUGS,
  type Project,
  PROJECTS,
  projectScreenshots,
} from "./projects.ts"
import { repeatClientsLine } from "./testimonials.ts"
import {
  type ArchiveEntry,
  archiveFrame,
  clientWork,
  clientWorkInOrder,
  firstSentence,
  hiredAgainSlugs,
  metaDescription,
  projectLead,
  projectStatus,
  repeatClientsSegments,
  workDescription,
  workScopeLine,
  yearSpan,
} from "./work.ts"

/** A lossy or extended WebP's pixel size, from its header. */
function webpSize(bytes: Uint8Array): { width: number; height: number } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const chunk = new TextDecoder().decode(bytes.subarray(12, 16))
  if (chunk === `VP8X`) {
    return {
      width: (view.getUint32(24, true) & 0xffffff) + 1,
      height: (view.getUint32(26, true) >>> 8) + 1,
    }
  }
  if (chunk === `VP8 `) {
    return {
      width: view.getUint16(26, true) & 0x3fff,
      height: view.getUint16(28, true) & 0x3fff,
    }
  }
  throw new Error(`Cannot read the size of a WebP whose first chunk is "${chunk}"`)
}

/** A project with only the fields a test sets. */
const project = (fields: Partial<Project>): Project => ({
  title: `Demo`,
  slug: `demo`,
  description: `A demo.`,
  ...fields,
})

describe(`the work data`, () => {
  it(`has twelve client projects, six highlights in order and the rest in the archive`, () => {
    const work = clientWork()

    expect(PROJECTS.length).toBe(12)
    expect(work.highlights.map((p) => p.slug)).toEqual([...HIGHLIGHT_SLUGS])
    expect(work.archive.length).toBe(6)
    expect(new Set(clientWorkInOrder(work).map((p) => p.slug)).size).toBe(12)
  })

  it(`sorts the archive newest first`, () => {
    const years = archiveProjects().map((p) => p.period!.from)

    expect(years).toEqual([...years].sort((a, b) => b - a))
  })

  it(`reads a project's status from its data`, () => {
    expect(projectStatus(project({ archived: true, externalURL: `https://a.example` })))
      .toBe(`archived`)
    expect(projectStatus(project({ externalURL: `https://a.example`, externalURLDead: true })))
      .toBe(`offline`)
    expect(projectStatus(project({ externalURL: `https://a.example` }))).toBe(`live`)
    expect(
      projectStatus(project({ externalURL: `https://a.example`, externalURLLabel: `Report` })),
    ).toBeNull()
    expect(projectStatus(project({}))).toBeNull()
  })

  it(`counts the years from the periods, and now while one runs`, () => {
    expect(yearSpan([
      project({ period: { from: 2018, to: 2019 } }),
      project({
        period: { from: 2015 },
      }),
    ])).toEqual({ from: 2015, to: 2019 })
    expect(yearSpan([project({ period: { from: 2020, ongoing: true } })]))
      .toEqual({ from: 2020, to: `now` })
    expect(() => yearSpan([project({})])).toThrow(`no project has a period`)
  })

  it(`writes the scope line from the data`, () => {
    expect(workScopeLine(ROLE)).toBe(`${ROLE} · 12 client projects, 2014–now`)
  })

  it(`fits the description in 155 characters by dropping names from the end`, () => {
    const full = workDescription(ROLE)
    const short = workDescription(ROLE, clientWork(), 130)

    expect(full.length).toBeLessThanOrEqual(155)
    expect(full).toContain(`SmartLite, FoodRazor and Corecircle`)
    expect(short.length).toBeLessThanOrEqual(130)
    expect(short).toContain(`including SmartLite:`)
    expect(short).not.toContain(`FoodRazor`)
  })

  it(`counts the offline archive projects, with "is" for one and "are" for more`, () => {
    const entry = (fields: Partial<Project>): ArchiveEntry => ({ project: project(fields) })
    const dead = { externalURL: `https://a.example`, externalURLDead: true }

    expect(archiveFrame([entry({}), entry({})])).toBe(`Earlier client work, newest first.`)
    expect(archiveFrame([entry(dead), entry({})])).toContain(`1 of these 2 projects is no longer`)
    expect(archiveFrame([entry(dead), entry(dead)])).toContain(`2 of these 2 projects are no`)
  })

  it(`names the projects whose client hired again`, () => {
    expect(hiredAgainSlugs().sort()).toEqual([`corecircle`, `foodrazor`, `microwork`, `roley`])
  })

  it(`cuts the repeat-clients line into runs that rejoin to it, marking each named project`, () => {
    const segments = repeatClientsSegments()

    expect(segments.map((s) => s.text).join(``)).toBe(repeatClientsLine())
    expect(segments.filter((s) => s.slug).length).toBeGreaterThan(0)
    for (const s of segments.filter((s) => s.slug)) {
      expect(PROJECTS.some((p) => p.slug === s.slug)).toBe(true)
    }
  })

  it(`leads with the outcome, else the description's first sentence`, () => {
    expect(projectLead(project({ outcome: `Shipped.`, description: `One. Two.` }))).toBe(`Shipped.`)
    expect(projectLead(project({ description: `One\n  thing. Two.` }))).toBe(`One thing.`)
    expect(firstSentence(`No stop`)).toBe(`No stop`)
  })

  it(`gives every project but FoodRazor a named screenshot caption, never "Screenshot N of M"`, () => {
    for (const p of PROJECTS.filter((p) => p.slug !== `foodrazor`)) {
      for (const { alt } of projectScreenshots(p)) {
        expect(alt, p.slug).not.toMatch(/^Screenshot \d+ of \d+$/)
      }
    }
  })

  it(`lists only screenshots, hero size variants and cards that are files under static/`, () => {
    for (const p of PROJECTS) {
      const urls = [
        ...projectScreenshots(p).map((s) => s.src),
        ...(p.heroSrcset?.split(`,`).map((s) => s.trim().split(` `)[0]) ?? []),
        ...(p.cardImage ? [p.cardImage.src] : []),
      ]
      for (const url of urls) {
        const file = new URL(`../static${url}`, import.meta.url)
        expect(
          Deno.statSync(file).isFile,
          `${p.slug} lists ${url}, which is not in apps/mpa/static/: rename the entry in projects.ts or the file`,
        ).toBe(true)
      }
    }
  })

  it(`states every screenshot's real pixel size, so no page moves while a picture loads`, () => {
    for (const p of PROJECTS) {
      for (const { src, width, height } of projectScreenshots(p)) {
        const file = Deno.readFileSync(new URL(`../static${src}`, import.meta.url))
        expect({ width, height }, `${src}: fix its size in projects.ts`).toEqual(webpSize(file))
      }
    }
  })

  it(`cuts a meta description at a word with an ellipsis, or keeps a sentence's stop`, () => {
    expect(metaDescription(`short  text`)).toBe(`short text`)
    expect(metaDescription(`alpha beta gamma delta`, 15)).toBe(`alpha beta…`)
    expect(metaDescription(`Alpha beta. Gamma`, 13)).toBe(`Alpha beta.`)
  })
})
