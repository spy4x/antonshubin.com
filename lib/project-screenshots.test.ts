// Colocated test for `projectScreenshots` in `./data.ts`. Named for the
// function under test, not `data.test.ts` — that file is owned by another
// unit of work in this wave.
import { assertEquals } from "jsr:@std/assert@^1.0.0"
import { existsSync } from "jsr:@std/fs@^1.0.0/exists"
import {
  archiveProjects,
  highlightProjects,
  type Project,
  projectScreenshots,
  screenshotCaption,
} from "./data.ts"

// FoodRazor's numbered captions are pinned by its tour (#562).
Deno.test("no client project but FoodRazor has a numbered screenshot caption", () => {
  for (const p of [...highlightProjects(), ...archiveProjects()]) {
    if (p.slug === "foodrazor") continue
    for (const { alt } of projectScreenshots(p)) {
      assertEquals(
        /^Screenshot \d+ of \d+$/.test(alt),
        false,
        `${p.slug}: ${alt}`,
      )
    }
  }
})

Deno.test("every screenshot, hero size variant and card a project lists is a file under static/", () => {
  for (const p of [...highlightProjects(), ...archiveProjects()]) {
    const urls = [
      ...projectScreenshots(p).map((s) => s.src),
      ...(p.heroSrcset?.split(",").map((s) => s.trim().split(" ")[0]) ?? []),
      ...(p.cardImage ? [p.cardImage.src] : []),
    ]
    for (const url of urls) {
      assertEquals(
        existsSync(`static${url}`),
        true,
        `${p.slug} lists ${url}, which is not in static/: rename the entry in lib/data.ts or the file`,
      )
    }
  }
})

Deno.test("carries width and height when the project has a screenshotSize", () => {
  const project: Project = {
    title: "SmartLite",
    slug: "smartlite",
    description: "…",
    screenshotURLs: ["01-dashboard.png", "02-lampboxes.png"],
    screenshotSize: { width: 1440, height: 1000 },
  }

  assertEquals(projectScreenshots(project), [
    {
      src: "/img/projects/smartlite/01-dashboard.png",
      alt: "Dashboard",
      width: 1440,
      height: 1000,
    },
    {
      src: "/img/projects/smartlite/02-lampboxes.png",
      alt: "Lampboxes",
      width: 1440,
      height: 1000,
    },
  ])
})

Deno.test("prefers screenshotSizes per file, then heroSize for index 0, then screenshotSize", () => {
  const project: Project = {
    title: "Mixed",
    slug: "mixed",
    description: "…",
    screenshotURLs: ["01-hero.png", "02-desk.webp", "03-phone.webp"],
    heroSize: { width: 1600, height: 1000 },
    screenshotSize: { width: 800, height: 600 },
    screenshotSizes: {
      "03-phone.webp": { width: 600, height: 1299 },
    },
  }

  assertEquals(projectScreenshots(project), [
    {
      src: "/img/projects/mixed/01-hero.png",
      alt: "Hero",
      width: 1600,
      height: 1000,
    },
    {
      src: "/img/projects/mixed/02-desk.webp",
      alt: "Desk",
      width: 800,
      height: 600,
    },
    {
      src: "/img/projects/mixed/03-phone.webp",
      alt: "Phone",
      width: 600,
      height: 1299,
    },
  ])
})

Deno.test("leaves width and height undefined without a screenshotSize", () => {
  const project: Project = {
    title: "Toread.Today",
    slug: "toread-today",
    description: "…",
    screenshotURLs: ["1.webp"],
  }

  const [image] = projectScreenshots(project)
  assertEquals(image.width, undefined)
  assertEquals(image.height, undefined)
})

Deno.test("returns an empty list for a project with no screenshots", () => {
  const project: Project = {
    title: "No Screens",
    slug: "no-screens",
    description: "…",
  }

  assertEquals(projectScreenshots(project), [])
})

Deno.test("a descriptive file name becomes the caption", () => {
  assertEquals(
    screenshotCaption("10-lamp-profiles.webp", 9, 12),
    "Lamp profiles",
  )
  assertEquals(
    screenshotCaption("05-editor-mobile.webp", 4, 9),
    "Editor (mobile)",
  )
  assertEquals(
    screenshotCaption("desktop-kanban.png", 1, 5),
    "Desktop kanban",
  )
})

Deno.test("a numbered file name falls back to its position", () => {
  assertEquals(screenshotCaption("3.webp", 2, 12), "Screenshot 3 of 12")
})
