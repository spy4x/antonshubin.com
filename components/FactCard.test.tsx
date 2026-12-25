import { assert } from "jsr:@std/assert@^1.0.0"
import { render } from "npm:preact-render-to-string@^6.6.3"
import { FactCard } from "./FactCard.tsx"

Deno.test("FactCard is a named aside with its markers around the library's card", () => {
  const html = render(
    <FactCard label="Project facts" data-project-facts data-home-facts>
      Rows
    </FactCard>,
  )
  const aside = html.match(/^<aside[^>]*>/)?.[0]
  assert(aside, html)
  for (
    const attribute of [
      'aria-label="Project facts"',
      "data-project-facts",
      "data-home-facts",
    ]
  ) {
    assert(aside.includes(attribute), `${attribute} missing: ${aside}`)
  }
  const box = html.slice(aside.length).match(/^<div[^>]*class="([^"]*)"/)?.[1]
  assert(box?.split(" ").includes("pc-card"), `no card inside: ${html}`)
})
