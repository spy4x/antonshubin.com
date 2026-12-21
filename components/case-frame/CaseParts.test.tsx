import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import { render } from "npm:preact-render-to-string@^6.6.3"
import { projects, projectScreenshots } from "../../lib/data.ts"
import { CaseGallery } from "./CaseParts.tsx"

Deno.test("the strip's counter names the slide's number among all the screenshots", () => {
  const project = Object.values(projects).flat().find((p) =>
    p.slug === "gopingu"
  )
  assert(project)
  const total = projectScreenshots(project).length
  assert(total > 2, "gopingu has a strip of several screenshots")
  const html = render(<CaseGallery project={project} />)
  const counter = html.match(/data-gallery-counter[^>]*>([^<]*)</)
  // The hero shows the first screenshot, so the strip starts at the second.
  assertEquals(counter?.[1], `2 / ${total}`)
})
