import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import { render } from "npm:preact-render-to-string@^6.6.3"
import { projects } from "../../lib/data.ts"
import { CaseGallery } from "./CaseParts.tsx"

Deno.test("the strip's counter names the slide's number among all the screenshots, like its caption", () => {
  const project = Object.values(projects).flat().find((p) =>
    p.slug === "gopingu"
  )
  assert(project)
  const html = render(<CaseGallery project={project} />)
  const caption = html.match(/Screenshot (\d+) of (\d+)/)
  assert(caption, "the first slide's caption numbers it among all")
  const counter = html.match(/data-gallery-counter[^>]*>([^<]*)</)
  assertEquals(counter?.[1], `${caption[1]} / ${caption[2]}`)
  assertEquals(caption[1], `2`)
})
