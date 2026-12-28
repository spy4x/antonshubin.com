import { assert, assertEquals } from "jsr:@std/assert@^1.0.0"
import { App } from "fresh"
import { highlightSlugs, projects } from "../lib/data.ts"
import type { State } from "../lib/utils.ts"

Deno.test("Home, Work and both crawler summaries show products without client projects", async () => {
  // Each test file has its own module graph. Empty it before loading page metadata.
  projects.freelance.splice(0)
  highlightSlugs.splice(0)
  const app = new App<State>()
  const { default: Home } = await import("../routes/index.tsx")
  const { default: Work } = await import("../routes/work/index.tsx")
  // Fresh's define.page infers never for pages without handler data.
  app.route("/", { component: Home as never })
  app.route("/work", { component: Work as never })
  app.get("/llms.txt", (await import("../routes/llms.txt.ts")).handler.GET)
  app.get(
    "/llms-full.txt",
    (await import("../routes/llms-full.txt.ts")).handler.GET,
  )
  const handle = app.handler()
  for (const path of ["/", "/work", "/llms.txt", "/llms-full.txt"]) {
    const response = await handle(new Request(`http://localhost${path}`))
    const body = await response.text()
    assertEquals(response.status, 200, path)
    if (path.endsWith(".txt")) {
      assert(
        body.includes("My own products are Pursekin, Seed and Issuemill"),
        path,
      )
    } else {
      assert(body.includes('aria-labelledby="products"'), path)
      for (const slug of ["pursekin", "seed", "issuemill"]) {
        assert(body.includes(`href="/tools/${slug}"`), path)
      }
      assert(!body.includes("Other client work:"), path)
      if (path === "/work") {
        assert(body.includes("No client projects to display yet."))
        assert(!body.includes("CollectionPage"))
      }
    }
  }
})
