import { assertEquals } from "jsr:@std/assert@^1.0.0"
import { tourSteps } from "./case-tour.ts"
import { findWorkProject } from "./work.ts"

Deno.test("only the step showing the project's first screenshot carries its heroSrcset, with sizes", () => {
  const smartlite = findWorkProject("smartlite")!
  const steps = tourSteps(smartlite, [
    { caption: "Alerts" },
    { caption: "Dashboard with invented poles" },
  ])
  assertEquals(steps.map((s) => s.image.srcset), [
    undefined,
    smartlite.heroSrcset,
  ])
  assertEquals(
    steps[1].image.sizes,
    "(min-width: 1024px) 54.5rem, calc(100vw - 2rem)",
  )
  assertEquals("sizes" in steps[0].image, false)
})

Deno.test("a tour step adds no srcset or sizes for a project without a heroSrcset", () => {
  const roley = findWorkProject("roley")!
  assertEquals(roley.heroSrcset, undefined)
  const [step] = tourSteps(roley, [{ caption: "Scripts (mobile)" }], "phone")
  assertEquals(Object.keys(step.image), ["src", "alt", "width", "height"])
})
